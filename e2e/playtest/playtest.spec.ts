import { readFileSync } from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_CALIBRATION_TIERS,
  DemoNarrator,
  DemoReport,
  DemoTimeline,
  SKILL_PROFILES,
  buildPlaytestConfigUrl,
  createSeededRng,
  createStagnationWatchdog,
  getDifficultyMeta,
  installDemoCursor,
  startStaticServer,
  summarizePlaytestTrials,
  writePlaytestArtifacts,
  type PlaytestConfigSnapshot,
  type PlaytestLiveMetrics,
  type PlaytestTrialRecord,
  type SkillProfileName,
  type TrialOutcome,
} from "@cognotik/e2e-demo-kit";
import { DEMO_ROOT, harness, showIntroSplash, showOutroSplash } from "../fixtures/demoHarness.ts";

const PLAYTEST_DIR = path.join(DEMO_ROOT, "playtest");
const REPO_ROOT = harness.config.repoRoot;
const TRIALS_PER_TIER = Math.max(
  1,
  Number.parseInt(process.env.PLAYTEST_TRIALS ?? "3", 10) || 3,
);
const TIERS = (process.env.PLAYTEST_TIERS ?? DEFAULT_CALIBRATION_TIERS.join(","))
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_TRIAL_MS = Math.max(
  6_000,
  Number.parseInt(process.env.PLAYTEST_MAX_TRIAL_MS ?? "14000", 10) || 14_000,
);

const NARRATION = {
  intro:
    "Welcome to the Where's Wordo difficulty calibration report. A fair Playwright bot reads only visible floating word strings on screen, judges them against its own English dictionary with human reading latency, and clicks targets via real pointer input.",
  grade3:
    "At Grade 3, gentle drift speed, 10.5-second fade lifetimes, and obvious decoys give an average player ample time to spot real words.",
  normal:
    "At Grade 10 Normal, standard drift physics, 5.5-second lifetimes, and mixed typos balance reading accuracy with crowd scanning.",
  insane:
    "At Insane difficulty, fast drift, 2.9-second lifetimes, dense crowds, and steep false-click penalties punish any hesitation.",
  outro:
    "All trial statistics, difficulty curves, and clickable configuration links are captured in the companion HTML report.",
} as const;

interface VisibleWord {
  id: number;
  text: string;
  x: number;
  y: number;
  clientX: number;
  clientY: number;
  ageMs: number;
  lifetimeMs: number;
}

interface WordoVisibleState {
  ready: boolean;
  content: string;
  canvasRect: { x: number; y: number; width: number; height: number };
  words: VisibleWord[];
}

let cachedDict: Set<string> | null = null;

/**
 * Client-side English vocabulary owned by the simulated player (never reads
 * hidden `isValid` flags from the game).
 */
function getBotDictionary(): Set<string> {
  if (cachedDict) return cachedDict;
  const raw = readFileSync(
    path.join(REPO_ROOT, "src", "words", "exclusionDict.txt"),
    "utf8",
  );
  const dict = new Set<string>();
  for (const line of raw.split(/\r?\n/)) {
    const w = line.trim().toLowerCase();
    if (w.length >= 2) dict.add(w);
  }
  // Also include the title mascot word "wordo"
  dict.add("wordo");
  cachedDict = dict;
  return dict;
}

async function runWheresWordoTrial(
  page: Page,
  appUrl: string,
  difficultyId: string,
  seed: string,
  skill: SkillProfileName,
  options?: { maxMs?: number; captureMid?: (label: string) => Promise<void> },
): Promise<PlaytestTrialRecord> {
  const profile = SKILL_PROFILES[skill];
  const rng = createSeededRng(`${difficultyId}:${seed}:${skill}`);
  const dict = getBotDictionary();
  const maxMs = options?.maxMs ?? MAX_TRIAL_MS;
  const queryUrl = buildPlaytestConfigUrl(appUrl, {
    difficultyId,
    seed,
    extraParams: { autostart: 1, content: "words" },
  });

  await page.goto(queryUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const pt = (window as any).__cognotikPlaytest;
    return Boolean(pt && pt.getPhase() === "playing" && pt.getVisibleState()?.ready);
  });
  await page.waitForTimeout(160);

  const watchdog = createStagnationWatchdog({
    maxStagnantMs: 8_000,
    maxTotalMs: maxMs,
  });

  let outcome: TrialOutcome = "timeout";
  let capturedMid = false;
  const clickedIds = new Set<number>();

  while (true) {
    const snap = await page.evaluate(() => {
      const pt = (window as any).__cognotikPlaytest;
      if (!pt) return null;
      return {
        phase: pt.getPhase() as string,
        metrics: pt.getMetrics() as PlaytestLiveMetrics,
        visible: pt.getVisibleState() as WordoVisibleState,
      };
    });
    if (!snap) break;

    if (snap.phase === "won") {
      outcome = "won";
      break;
    }
    if (snap.phase === "lost") {
      outcome = "lost";
      break;
    }

    const rect = snap.visible.canvasRect;
    const inBounds = snap.visible.words.filter(
      (w) =>
        !clickedIds.has(w.id) &&
        w.x > 40 &&
        w.x < rect.width - 40 &&
        w.y > 40 &&
        w.y < rect.height - 40 &&
        (w.lifetimeMs < 0 || w.ageMs < w.lifetimeMs * 0.8),
    );

    // Fair classification using ONLY the visible text string + bot's own English dictionary
    const recognized: VisibleWord[] = [];
    const unrecognized: VisibleWord[] = [];
    for (const w of inBounds) {
      const clean = w.text.trim().toLowerCase().replace(/[^a-z]/g, "");
      if (clean && dict.has(clean)) {
        recognized.push(w);
      } else {
        unrecognized.push(w);
      }
    }

    // Human-like reading & visual crowd-scanning delay
    const crowdPenalty = Math.min(300, Math.round(inBounds.length * 4.5));
    let target: VisibleWord | null = null;

    if (rng() < profile.mistakeRate && unrecognized.length > 0) {
      target = unrecognized[Math.floor(rng() * unrecognized.length)];
    } else if (recognized.length > 0) {
      // Pick one of the fresher visible words
      recognized.sort((a, b) => a.ageMs - b.ageMs);
      target = recognized[Math.floor(rng() * Math.min(3, recognized.length))];
    }

    if (target) {
      const readMs = Math.min(
        750,
        Math.round(profile.reactionMs + crowdPenalty + target.text.length * 14),
      );
      await page.waitForTimeout(readMs);

      // Re-query current screen position (since words drift!) and click with slight motor jitter
      const latestPos = await page.evaluate((id) => {
        const pt = (window as any).__cognotikPlaytest;
        const vis = pt?.getVisibleState() as WordoVisibleState | undefined;
        const w = vis?.words.find((item) => item.id === id);
        return w ? { clientX: w.clientX, clientY: w.clientY } : null;
      }, target.id);

      if (latestPos) {
        const jitterX = (rng() - 0.5) * 14 * profile.jitter;
        const jitterY = (rng() - 0.5) * 10 * profile.jitter;
        await page.mouse.click(latestPos.clientX + jitterX, latestPos.clientY + jitterY);
        clickedIds.add(target.id);
      }
      await page.waitForTimeout(80);
    } else {
      await page.waitForTimeout(140);
    }

    if (!capturedMid && options?.captureMid && watchdog.elapsedMs() >= Math.min(3500, maxMs * 0.45)) {
      capturedMid = true;
      await options.captureMid(`${difficultyId} (${seed})`);
    }

    const fp = `${snap.metrics.score}:${snap.metrics.moves}:${snap.metrics.mistakes}:${inBounds.length}`;
    const status = watchdog.tick(fp);
    if (status !== "ok") {
      outcome = status;
      break;
    }
  }

  const finalSnap = await page.evaluate(() => {
    const pt = (window as any).__cognotikPlaytest;
    return {
      cfg: pt.getConfig() as PlaytestConfigSnapshot,
      metrics: pt.getMetrics() as PlaytestLiveMetrics,
    };
  });

  return {
    gameId: "wheres-wordy",
    difficultyId,
    difficultyRank: getDifficultyMeta(difficultyId).rank,
    levelOrMode: finalSnap.cfg.levelOrMode ?? "campaign-S1",
    seed,
    skillProfile: skill,
    outcome,
    score: finalSnap.metrics.score,
    elapsedMs: Math.max(finalSnap.metrics.elapsedMs, watchdog.elapsedMs()),
    moves: finalSnap.metrics.moves ?? 0,
    progress: finalSnap.metrics.progress ?? 0,
    mistakes: finalSnap.metrics.mistakes ?? 0,
    configUrl: buildPlaytestConfigUrl("../../index.html", {
      difficultyId,
      seed,
    }),
    params: finalSnap.cfg.params,
    custom: finalSnap.metrics.custom,
    timestamp: new Date().toISOString(),
  };
}

test.describe("Where's Wordo — Fair Playtest & Difficulty Calibration", () => {
  test("runs multi-seed difficulty benchmark and builds narrated HTML analysis report", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const server = await (harness.config.startServer
      ? harness.config.startServer()
      : startStaticServer({
          rootDir: harness.config.repoRoot,
          ...(harness.config.server ?? {}),
        }));

    const timeline = new DemoTimeline({
      slug: "playtest",
      title: "Where's Wordo — Difficulty Playtest & Calibration",
    });
    const report = new DemoReport({
      demoDir: PLAYTEST_DIR,
      demoRoot: DEMO_ROOT,
      slug: "playtest",
      title: "Where's Wordo — Difficulty Playtest & Calibration Report",
      projectName: "Where's Wordo",
      tokensCssPath: harness.config.tokensCssPath,
      timeline,
    });
    const narrator = new DemoNarrator({
      demoDir: PLAYTEST_DIR,
      ...(harness.config.narrator ?? {}),
    });

    report.init();
    await installDemoCursor(page);
    await narrator.prerender(Object.values(NARRATION));
    narrator.start();

    const trials: PlaytestTrialRecord[] = [];

    try {
      await showIntroSplash(page, narrator, {
        badge: "Playtest Analysis",
        title: "Where's Wordo",
        subtitle: "Fair Simulated Player · Empirical Difficulty Calibration",
        commands: ["playtest:bench", "playtest:report"],
      });

      report.startSection("Empirical Benchmark Sweep");
      report.logNarration(NARRATION.intro);

      const showcaseTiers = new Set(["grade-3", "grade-10", "insane"]);
      for (const tier of TIERS) {
        for (let i = 0; i < TRIALS_PER_TIER; i += 1) {
          const seed = `cal-${String(i + 1).padStart(2, "0")}`;
          const isShowcase = i === 0 && showcaseTiers.has(tier);
          const rec = await runWheresWordoTrial(page, server.url, tier, seed, "average", {
            captureMid: isShowcase
              ? async (label) => {
                  await report.capture(
                    page,
                    `mid-${tier}`,
                    `Live fair-bot crowd spotting at ${label}.`,
                  );
                }
              : undefined,
          });
          trials.push(rec);
        }
      }
      report.endSection("passed");

      report.startSection("Difficulty Contrast Showcase");
      for (const [tier, line] of [
        ["grade-3", NARRATION.grade3],
        ["grade-10", NARRATION.normal],
        ["insane", NARRATION.insane],
      ] as const) {
        report.logNarration(line);
        await narrator.speakDuring(page, line, async () => {
          await runWheresWordoTrial(page, server.url, tier, "showcase-01", "average", {
            maxMs: narrator.enabled ? 7000 : 2500,
          });
        });
        await report.capture(
          page,
          `showcase-${tier}`,
          `End-of-clip state at ${getDifficultyMeta(tier).label}.`,
        );
      }
      report.endSection("passed");

      const summary = summarizePlaytestTrials(trials, {
        gameId: "wheres-wordy",
        gameTitle: "Where's Wordo",
        archetype: "Crowd Word Spotting / Visual Reflex",
        scoringMode: "endless-score",
        notes: [
          `Fair dictionary-based bot reading ONLY visible floating strings & screen coordinates (never reading hidden isValid flags).`,
          `Average profile: ${SKILL_PROFILES.average.reactionMs}ms reaction + crowd-size scan latency, ${Math.round(SKILL_PROFILES.average.mistakeRate * 100)}% decoy-click rate.`,
          `Tested ${TRIALS_PER_TIER} seeded trials across ${TIERS.length} difficulty tiers.`,
        ],
      });
      writePlaytestArtifacts(PLAYTEST_DIR, trials, summary);
      report.attachPlaytestSummary(summary);

      report.startSection("Calibration Summary");
      report.logNarration(NARRATION.outro);
      await narrator.say(page, NARRATION.outro);
      await showOutroSplash(page, narrator);
      report.endSection("passed");

      expect(trials.length).toBeGreaterThan(0);
    } finally {
      const video = page.video();
      await page.close().catch(() => {});
      const rawVideoPath = video ? await video.path().catch(() => undefined) : undefined;
      if (narrator.enabled && rawVideoPath) {
        const composed = narrator.composeVideo(rawVideoPath);
        if (composed) {
          report.setVideo(composed);
        }
      }
      report.write();
      await server.stop();
    }
  });
});
