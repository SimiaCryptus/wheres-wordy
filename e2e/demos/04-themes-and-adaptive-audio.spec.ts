import { test, expect } from "@playwright/test";
import {
  clickValidWord,
  defineEpisode,
  demoClick,
  demoWait,
  showIntroSplash,
  showOutroSplash,
  waitForGameReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Where's Wordo ships with nine perceptual color palettes solved for crisp reading contrast — including all eight canonical Cognotik themes plus our signature Storybook palette.",
  storybookTheme:
    "Open Settings to switch into Storybook mode — warm illustrated-book cream paper paired with bold crimson and cobalt ink.",
  synthwaveAndQuest:
    "Every theme updates the live Canvas backdrop, word badges, and controls instantly without reloading — from ultraviolet Synthwave to warm Quest Log parchment.",
  tartletAudio:
    "Under the hood, a three-layer procedural Tartlet soundtrack reacts live to your stage, streak, and countdown timer. Open the Soundtrack Synth drawer to inspect or tweak the live music.",
  closing:
    "That wraps up our tour of Where's Wordo! Grab your magnifying glass, pick a theme, and see how many real words you can spot in the crowd.",
} as const;

defineEpisode(
  test,
  {
    slug: "04-themes-and-adaptive-audio",
    title: "Episode 4 — Themes & Adaptive Soundtrack",
    testTitle:
      "Episode 4: Live ThemeCAD theme switching (Storybook, Synthwave, Quest Log) and Tartlet Synth drawer",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 4",
      title: "Themes & Adaptive Soundtrack",
      subtitle:
        "Switch live across Storybook, Synthwave, and Quest Log palettes and open the procedural Tartlet Synth drawer.",
      commands: ["⚙ Settings", "9 Themes", "Tartlet Synth"],
    });

    await page.goto(`${appUrl}?stage=3&seed=DEMO4&autostart=1`);
    await waitForGameReady(page);

    await narrator.say(page, NARRATION.intro);

    // Open Settings and select Storybook signature theme
    await narrator.speakDuring(page, NARRATION.storybookTheme, async () => {
      await demoClick(page, page.locator("#btn-settings"), { paced });
      await expect(page.locator("#modal-settings")).toBeVisible();
      await demoClick(
        page,
        page.locator("#theme-swatches .swatch-btn", { hasText: "Storybook" }),
        { paced },
      );
      await demoClick(
        page,
        page.locator('#modal-settings [data-close="modal-settings"]'),
        { paced },
      );
      await expect(page.locator("#modal-settings")).toBeHidden();
      await demoWait(page, paced, 600, 120);
    });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "storybook");
    await demo.capture(
      page,
      "01-storybook-theme",
      "Signature Storybook theme: warm cream illustrated-book paper with crimson and cobalt ink accents.",
    );

    // Switch to Synthwave, then Quest Log
    await narrator.speakDuring(page, NARRATION.synthwaveAndQuest, async () => {
      await demoClick(page, page.locator("#btn-settings"), { paced });
      await demoClick(
        page,
        page.locator("#theme-swatches .swatch-btn", { hasText: "Synthwave" }),
        { paced },
      );
      await demoClick(
        page,
        page.locator('#modal-settings [data-close="modal-settings"]'),
        { paced },
      );
      await demoWait(page, paced, 500, 100);
    });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "synthwave");
    await demo.capture(
      page,
      "02-synthwave-theme",
      "Synthwave theme transforming the entire Canvas playfield and HUD into ultraviolet neon.",
    );

    await demoClick(page, page.locator("#btn-settings"), { paced });
    await demoClick(
      page,
      page.locator("#theme-swatches .swatch-btn", { hasText: "Quest Log" }),
      { paced },
    );

    // Open Tartlet Synth drawer and close settings
    await narrator.speakDuring(page, NARRATION.tartletAudio, async () => {
      await demoClick(page, page.locator("#btn-toggle-synth"), { paced });
      await expect(page.locator("#synth-drawer")).toBeVisible();
      await demoClick(
        page,
        page.locator('#modal-settings [data-close="modal-settings"]'),
        { paced },
      );
      await clickValidWord(page, paced);
      await demoWait(page, paced, 700, 140);
    });
    await expect(page.locator("html")).toHaveAttribute("data-theme", "questLog");
    await demo.capture(
      page,
      "03-questlog-and-synth",
      "Quest Log warm parchment theme with the live Tartlet Soundtrack Synth drawer open during gameplay.",
    );

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
