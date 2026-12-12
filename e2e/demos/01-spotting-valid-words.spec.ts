import { test, expect } from "@playwright/test";
import {
  clickDecoyWord,
  clickValidWord,
  defineEpisode,
  demoClick,
  demoPressKey,
  demoWait,
  showIntroSplash,
  showOutroSplash,
  waitForGameReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Welcome to Where's Wordo — a bustling, storybook-style word cloud where you spot real English words hidden among gobbledygook and sneaky misspellings.",
  launch:
    "Hit Play to open Stage One, The Quiet Page. Words pop into the crowd and fade over time, while the top bar tracks your score, progress, countdown timer, and streak multiplier.",
  collectStreak:
    "Tap or click real English words to collect them with an ink-stamp burst. Catching words quickly earns a Fresh Catch speed bonus and ramps up your streak multiplier.",
  falsePenalty:
    "Watch your step, though — clicking a piece of gobbledygook deducts negative points, wobbles the tile in red, and resets your streak.",
  pause:
    "Press Escape or P at any moment to pause the clock, inspect your active stage and difficulty, or open Settings and Controls.",
  closing:
    "That is the core seek-and-find loop of Where's Wordo. Next, we will jump into colliding word physics, Red-Pen combos, and powerups.",
} as const;

defineEpisode(
  test,
  {
    slug: "01-spotting-valid-words",
    title: "Episode 1 — Spotting Valid Words",
    testTitle:
      "Episode 1: Welcome overlay, valid word streak, false-positive penalty, and pause",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 1",
      title: "Spotting Valid Words",
      subtitle:
        "Scan The Quiet Page, collect real English words before they fade, avoid gobbledygook traps, and pause anytime.",
      commands: ["Click / Tap", "Fresh Catch", "Esc Pause"],
    });

    await page.goto(`${appUrl}?seed=DEMO1`);
    await waitForGameReady(page);
    await expect(page.locator("#welcome-title")).toHaveText("Where's Wordo");

    await narrator.say(page, NARRATION.intro);
    await demo.capture(
      page,
      "01-welcome-screen",
      "Where's Wordo welcome overlay with Signature/Classic ruleset toggle, mode selector, and difficulty presets.",
    );

    await narrator.speakDuring(page, NARRATION.launch, async () => {
      await demoClick(page, page.locator("#btn-play"), { paced });
      await expect(page.locator("#modal-welcome")).toBeHidden();
      await demoWait(page, paced, 1000, 150);
    });
    await demo.capture(
      page,
      "02-quiet-page-crowd",
      "Stage 1 (The Quiet Page) live word cloud mixing everyday English words with gobbledygook decoys.",
    );

    await narrator.speakDuring(page, NARRATION.collectStreak, async () => {
      await clickValidWord(page, paced);
      await clickValidWord(page, paced);
      await clickValidWord(page, paced);
      await demoWait(page, paced, 400, 100);
    });
    await expect(page.locator("#hud-score")).not.toHaveText("0");
    await demo.capture(
      page,
      "03-valid-word-streak",
      "Ink-stamp bursts and rising score telemetry after collecting three consecutive valid words.",
    );

    await narrator.speakDuring(page, NARRATION.falsePenalty, async () => {
      await clickDecoyWord(page, paced);
      await demoWait(page, paced, 600, 120);
    });
    await demo.capture(
      page,
      "04-false-positive-penalty",
      "Negative-point penalty popup and red wobble feedback after clicking a gobbledygook decoy.",
    );

    await narrator.speakDuring(page, NARRATION.pause, async () => {
      await demoPressKey(page, "Escape", { paced });
      await expect(page.locator("#modal-pause")).toBeVisible();
      await demoWait(page, paced, 700, 120);
    });
    await demo.capture(
      page,
      "05-pause-overlay",
      "Clean Pause modal showing active stage and difficulty with Resume, Restart, Settings, and Main Menu actions.",
    );

    await demoClick(page, page.locator("#btn-resume"), { paced });
    await expect(page.locator("#modal-pause")).toBeHidden();

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
