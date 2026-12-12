import { test, expect } from "@playwright/test";
import {
  clickDecoyWord,
  clickValidWord,
  defineEpisode,
  demoClick,
  demoPressKey,
  demoWait,
  seedPowerupSlots,
  showIntroSplash,
  showOutroSplash,
  waitForGameReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "By Stage Four, Bumper Press, the page comes alive — word tiles drift, gently rotate, and elastically collide while real-world misspellings join the crowd.",
  redPenSynergy:
    "Toggle Red Pen mode with F — or right-click and swipe — to cross out fake words. Chain a fake strike with a valid catch within two seconds for a Sharp Eye Sync bonus!",
  freezeAndLoupe:
    "Streaks and synergy fill your Powerup Gauge. Press One for Time Freeze to halt motion and timers, then Two for Loupe Spotlight to shimmer every real word on screen.",
  decoyPurge:
    "Need instant breathing room? Trigger Decoy Purge in slot Three to red-pen and sweep half the impostors off the page at once.",
  closing:
    "Combining Red-Pen strikes with valid catches turns dense colliding crowds into high-scoring combo chains. Next, let us explore tricky misspellings and Classic Static Page mode.",
} as const;

defineEpisode(
  test,
  {
    slug: "02-synergy-and-powerups",
    title: "Episode 2 — Collisions, Red-Pen Synergy & Powerups",
    testTitle:
      "Episode 2: Bumper Press colliding physics, Red-Pen True/False synergy, and powerup hotbar",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 2",
      title: "Collisions & Synergy Powerups",
      subtitle:
        "Experience 2D colliding word tiles, Red-Pen True/False combos, Time Freeze, Loupe Spotlight, and Decoy Purge.",
      commands: ["F Red Pen", "1 Freeze", "2 Loupe", "3 Purge"],
    });

    await page.goto(`${appUrl}?stage=4&seed=DEMO2&autostart=1`);
    await waitForGameReady(page);
    await expect(page.locator("#modal-welcome")).toBeHidden();

    await narrator.speakDuring(page, NARRATION.intro, async () => {
      await demoWait(page, paced, 1800, 220);
    });
    await demo.capture(
      page,
      "01-bumper-press-collisions",
      "Stage 4 (Bumper Press) with drifting, gently rotating, and elastically colliding word tiles.",
    );

    // Demonstrate Red-Pen Strike + Valid Collect within 2s -> Sharp Eye Sync
    await narrator.speakDuring(page, NARRATION.redPenSynergy, async () => {
      await demoClick(page, page.locator("#btn-red-pen"), { paced });
      await expect(page.locator("#btn-red-pen")).toHaveAttribute(
        "aria-pressed",
        "true",
      );
      await clickDecoyWord(page, paced);
      await demoClick(page, page.locator("#btn-red-pen"), { paced });
      await expect(page.locator("#btn-red-pen")).toHaveAttribute(
        "aria-pressed",
        "false",
      );
      await clickValidWord(page, paced);
      await demoWait(page, paced, 500, 120);
    });
    await demo.capture(
      page,
      "02-red-pen-synergy",
      "Concurrent True + False match triggering Sharp Eye Sync (+150) and charging the Powerup Gauge.",
    );

    // Slot Freeze, Loupe, Purge for deterministic showcase
    await seedPowerupSlots(page, ["freeze", "loupe", "purge"]);

    await narrator.speakDuring(page, NARRATION.freezeAndLoupe, async () => {
      await demoPressKey(page, "1", { paced });
      await demoWait(page, paced, 450, 120);
      await demoPressKey(page, "1", { paced }); // Loupe shifted to slot 1
      await demoWait(page, paced, 700, 150);
    });
    await demo.capture(
      page,
      "03-loupe-and-freeze",
      "Time Freeze and Loupe Spotlight active together — motion halted and valid words glowing gold.",
    );

    await narrator.speakDuring(page, NARRATION.decoyPurge, async () => {
      await demoPressKey(page, "1", { paced }); // Purge shifted to slot 1
      await demoWait(page, paced, 500, 120);
      await clickValidWord(page, paced);
      await demoWait(page, paced, 400, 100);
    });
    await demo.capture(
      page,
      "04-decoy-purge",
      "Decoy Purge sweeping away half the decoys to leave real words wide open.",
    );

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
