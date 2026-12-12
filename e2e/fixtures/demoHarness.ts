import path from "node:path";
import type { Page } from "@playwright/test";
import {
  createDemoHarness,
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
} from "@cognotik/e2e-demo-kit";

export {
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
};

const E2E_ROOT = path.resolve(import.meta.dirname, "..");
const REPO_ROOT = path.resolve(E2E_ROOT, "..");

export const harness = createDemoHarness({
  projectName: "Where's Wordo",
  brandLabel: "Where's Wordo",
  repoRoot: REPO_ROOT,
  repoUrl: "https://games.cognotik.com/games/wheres-wordy/",
  installCmd: "./serve",
  tokensCssPath: path.join(REPO_ROOT, "tokens.css"),
  defaultTheme: "mainMenu",
});

export const {
  DEMO_ROOT,
  SERIES_DIR,
  setupEpisode,
  defineEpisode,
  showIntroSplash,
  showOutroSplash,
  buildSeriesIndex,
} = harness;

// --- Where's Wordo deterministic demo helpers ---

export async function waitForGameReady(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const c = document.getElementById("game-canvas") as HTMLCanvasElement | null;
    const api = (window as unknown as { __WHERES_WORDO__?: { state?: unknown } })
      .__WHERES_WORDO__;
    return Boolean(c && c.width > 0 && c.height > 0 && api?.state);
  });
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

export async function demoWait(
  page: Page,
  paced: boolean,
  pacedMs: number,
  fastMs = 120,
): Promise<void> {
  await page.waitForTimeout(paced ? pacedMs : fastMs);
}

interface WordTarget {
  id: number;
  text: string;
  clientX: number;
  clientY: number;
  isValid: boolean;
  isWordo: boolean;
  hasCorrection: boolean;
}

/**
 * Inspect active words from `window.__WHERES_WORDO__.state` and return the
 * viewport client coordinates of a matching clickable word.
 */
export async function findWordTarget(
  page: Page,
  filter: { isValid: boolean; preferCorrection?: boolean; preferWordo?: boolean },
): Promise<WordTarget | null> {
  return page.evaluate((opts) => {
    const canvas = document.getElementById("game-canvas");
    const api = (
      window as unknown as {
        __WHERES_WORDO__?: {
          state: {
            words: Array<{
              id: number;
              text: string;
              x: number;
              y: number;
              ageMs: number;
              lifetimeMs: number;
              state: string;
              isValid: boolean;
              isWordo: boolean;
              correction?: { word: string; hint: string } | null;
            }>;
          };
        };
      }
    ).__WHERES_WORDO__;
    if (!canvas || !api?.state) return null;

    const rect = canvas.getBoundingClientRect();
    const candidates = api.state.words.filter(
      (w) =>
        w.state === "active" &&
        w.isValid === opts.isValid &&
        w.x > 60 &&
        w.x < rect.width - 60 &&
        w.y > 50 &&
        w.y < rect.height - 50 &&
        (!Number.isFinite(w.lifetimeMs) || w.ageMs < w.lifetimeMs * 0.72),
    );
    if (candidates.length === 0) return null;

    let pick = candidates[candidates.length - 1];
    if (opts.preferWordo) {
      const wordo = candidates.find((w) => w.isWordo);
      if (wordo) pick = wordo;
    } else if (opts.preferCorrection) {
      const withCorr = candidates.find((w) => Boolean(w.correction));
      if (withCorr) pick = withCorr;
    }

    return {
      id: pick.id,
      text: pick.text,
      clientX: rect.left + pick.x,
      clientY: rect.top + pick.y,
      isValid: pick.isValid,
      isWordo: pick.isWordo,
      hasCorrection: Boolean(pick.correction),
    };
  }, filter);
}

/**
 * Deterministically find and click a live valid word on the canvas.
 */
export async function clickValidWord(
  page: Page,
  paced: boolean,
  opts: { preferWordo?: boolean } = {},
): Promise<WordTarget | null> {
  const target = await findWordTarget(page, {
    isValid: true,
    preferWordo: opts.preferWordo,
  });
  if (!target) return null;
  await demoClickPoint(page, target.clientX, target.clientY, { paced });
  await demoWait(page, paced, 420, 80);
  return target;
}

/**
 * Deterministically find and click a live decoy word (either collecting it to
 * demonstrate a false-positive penalty, or striking it when Red-Pen is active).
 */
export async function clickDecoyWord(
  page: Page,
  paced: boolean,
  opts: { preferCorrection?: boolean } = {},
): Promise<WordTarget | null> {
  const target = await findWordTarget(page, {
    isValid: false,
    preferCorrection: opts.preferCorrection,
  });
  if (!target) return null;
  await demoClickPoint(page, target.clientX, target.clientY, { paced });
  await demoWait(page, paced, 500, 90);
  return target;
}

/**
 * Slot specific powerups into the HUD for deterministic demonstration.
 */
export async function seedPowerupSlots(
  page: Page,
  slots: string[],
): Promise<void> {
  await page.evaluate((ids) => {
    const api = (
      window as unknown as {
        __WHERES_WORDO__?: {
          state: { powerups: { slots: string[] } };
        };
      }
    ).__WHERES_WORDO__;
    if (!api?.state) return;
    api.state.powerups.slots.splice(0, api.state.powerups.slots.length, ...ids);
  }, slots);
  await page.waitForTimeout(160);
}

/**
 * Complete all remaining valid words in Classic mode cleanly for victory demo.
 */
export async function finishClassicPage(
  page: Page,
  paced: boolean,
): Promise<void> {
  // Click the last 2 visually with the demo cursor, and auto-collect the rest first
  await page.evaluate(() => {
    const api = (
      window as unknown as {
        __WHERES_WORDO__?: {
          state: {
            words: Array<{ state: string; isValid: boolean }>;
            interactWithWord: (w: unknown, action: string) => void;
          };
        };
      }
    ).__WHERES_WORDO__;
    if (!api?.state) return;
    const valid = api.state.words.filter((w) => w.state === "active" && w.isValid);
    for (let i = 0; i < valid.length - 2; i++) {
      api.state.interactWithWord(valid[i], "collect");
    }
  });
  await demoWait(page, paced, 300, 80);
  await clickValidWord(page, paced);
  await clickValidWord(page, paced);
}
