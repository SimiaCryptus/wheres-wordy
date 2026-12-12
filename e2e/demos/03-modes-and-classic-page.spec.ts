import { test, expect } from "@playwright/test";
import {
  clickDecoyWord,
  clickValidWord,
  defineEpisode,
  demoWait,
  finishClassicPage,
  showIntroSplash,
  showOutroSplash,
  waitForGameReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Higher stages like Proofreader's Rush pit your eyes against famously tricky English misspellings. If a sneaky typo trips you up, Where's Wordo flashes the exact spelling correction right on screen.",
  classicIntro:
    "Prefer a calm, unhurried seek-and-find? Switch to Classic Static Page mode for a still word cloud with zero timers, zero collisions, and a hidden striped Wordo target.",
  classicHunt:
    "Scan the static page at your own pace, catching the red-and-white-striped Wordo for two-and-a-half times points while circling every remaining valid word.",
  victory:
    "Clear every valid word to earn your star rating, accuracy breakdown, isolated personal best, and a shareable setup link right in the URL.",
  closing:
    "Whether you crave high-speed proofreading chaos or a relaxed printed-page hunt, Where's Wordo adapts to your pace. Next, we will showcase themes and adaptive music.",
} as const;

defineEpisode(
  test,
  {
    slug: "03-modes-and-classic-page",
    title: "Episode 3 — Misspellings & Classic Static Page",
    testTitle:
      "Episode 3: Stage 5 misspelling correction feedback, Classic Static Page mode, and victory review",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 3",
      title: "Misspellings & Classic Page",
      subtitle:
        "See instant spelling corrections in Proofreader's Rush, then clear a calm Classic Static Page.",
      commands: ["Stage 5 Hard", "?classic=1", "Share Setup"],
    });

    await page.goto(`${appUrl}?stage=5&diff=hard&seed=DEMO3&autostart=1`);
    await waitForGameReady(page);

    await narrator.speakDuring(page, NARRATION.intro, async () => {
      await demoWait(page, paced, 600, 120);
      await clickDecoyWord(page, paced, { preferCorrection: true });
      await demoWait(page, paced, 700, 150);
    });
    await demo.capture(
      page,
      "01-proofreaders-rush",
      "Stage 5 (Proofreader's Rush) displaying an instant misspelling correction tag after a decoy click.",
    );

    // Navigate cleanly to Classic Static Page via canonical ?classic=1 URL param
    await narrator.speakDuring(page, NARRATION.classicIntro, async () => {
      await page.goto(`${appUrl}?classic=1&diff=easy&seed=CLASSIC3&autostart=1`);
      await waitForGameReady(page);
      await expect(page.locator("#hud-mode-badge")).toHaveText("CLASSIC");
      await demoWait(page, paced, 800, 150);
    });
    await demo.capture(
      page,
      "02-classic-static-page",
      "Classic Static Page mode (?classic=1) with the CLASSIC HUD badge, non-fading crowd, and hidden striped Wordo.",
    );

    await narrator.speakDuring(page, NARRATION.classicHunt, async () => {
      await clickValidWord(page, paced, { preferWordo: true });
      await clickValidWord(page, paced);
      await demoWait(page, paced, 500, 120);
    });
    await demo.capture(
      page,
      "03-classic-progress",
      "Catching the striped Wordo bonus target and collecting valid words on the Classic Static Page.",
    );

    await narrator.speakDuring(page, NARRATION.victory, async () => {
      await finishClassicPage(page, paced);
      await expect(page.locator("#modal-end")).toBeVisible();
      await demoWait(page, paced, 900, 150);
    });
    await demo.capture(
      page,
      "04-stage-clear-modal",
      "Stage Clear victory modal displaying star rating, score vs. isolated Classic personal best, accuracy, and Share Setup.",
    );

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
