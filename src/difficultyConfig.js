/**
 * Standardized 11-level difficulty calibration for Where's Wordo.
 *
 * Maps the canonical Cognotik scale (`grade-3`..`grade-10` [Normal], `hard`,
 * `very-hard`, `insane`) onto both pedagogical content (vocabulary tier &
 * word length, math expression tier, decoy subtlety) and pacing/mechanics
 * (fade lifetime, drift speed, crowd density, valid ratio, timer scale,
 * false-click penalty, Classic page counts, and Endless focus hearts).
 *
 * `grade-10` (Grade 10 (Normal)) preserves the game's exact original Normal baseline.
 */

import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_LEVELS,
  describeDifficulty,
  interpolateDifficulty,
  normalizeDifficulty,
  pickDifficultyTier,
} from './difficultySync.js';

const CONTENT_TIERS = Object.freeze({
  'grade-3': {
    decoyShift: -2,
    maxWordTier: 1,
    maxWordLength: 6,
    maxMathTier: 1,
    tierBoost: 0,
    maxHearts: 7,
    decoyBlurb: 'Obvious gobbledygook · everyday words',
  },
  'grade-4': {
    decoyShift: -2,
    maxWordTier: 1,
    maxWordLength: 7,
    maxMathTier: 1,
    tierBoost: 0,
    maxHearts: 7,
    decoyBlurb: 'Gobbledygook decoys · Grade 4 vocabulary',
  },
  'grade-5': {
    decoyShift: -1,
    maxWordTier: 2,
    maxWordLength: 8,
    maxMathTier: 2,
    tierBoost: 0,
    maxHearts: 7,
    decoyBlurb: 'Light pseudo-words · Grade 5 vocabulary',
  },
  'grade-6': {
    decoyShift: -1,
    maxWordTier: 2,
    maxWordLength: 9,
    maxMathTier: 2,
    tierBoost: 0,
    maxHearts: 6,
    decoyBlurb: 'Pseudo-words & gentle decoys',
  },
  'grade-7': {
    decoyShift: -1,
    maxWordTier: 3,
    maxWordLength: 10,
    maxMathTier: 3,
    tierBoost: 0,
    maxHearts: 6,
    decoyBlurb: 'Pseudo-words & early typos',
  },
  'grade-8': {
    decoyShift: 0,
    maxWordTier: 3,
    maxWordLength: 11,
    maxMathTier: 3,
    tierBoost: 0,
    maxHearts: 6,
    decoyBlurb: 'Mixed pseudo-words & typos',
  },
  'grade-9': {
    decoyShift: 0,
    maxWordTier: 4,
    maxWordLength: null,
    maxMathTier: 4,
    tierBoost: 0,
    maxHearts: 5,
    decoyBlurb: 'Upper-school words & typos',
  },
  'grade-10': {
    decoyShift: 0,
    maxWordTier: 4,
    maxWordLength: null,
    maxMathTier: 4,
    tierBoost: 0,
    maxHearts: 5,
    decoyBlurb: 'Mixed pseudo-words & typos',
  },
  hard: {
    decoyShift: 1,
    maxWordTier: 4,
    maxWordLength: null,
    maxMathTier: 4,
    tierBoost: 1,
    maxHearts: 4,
    decoyBlurb: 'Common misspellings & brisk pace',
  },
  'very-hard': {
    decoyShift: 2,
    maxWordTier: 4,
    maxWordLength: null,
    maxMathTier: 4,
    tierBoost: 1,
    maxHearts: 3,
    decoyBlurb: 'Subtle typos & fast physics',
  },
  insane: {
    decoyShift: 3,
    maxWordTier: 4,
    maxWordLength: null,
    maxMathTier: 4,
    tierBoost: 2,
    maxHearts: 2,
    decoyBlurb: 'Near-miss master typos · maximum speed',
  },
});

function roundTo(val, step) {
  return Math.round(val / step) * step;
}

/**
 * Build the calibrated difficulty config for any canonical level ID (or alias/rank).
 * @param {string | number | object} [levelOrId=DEFAULT_DIFFICULTY]
 */
export function getDifficultyConfig(levelOrId = DEFAULT_DIFFICULTY) {
  const info = describeDifficulty(levelOrId);
  const tier = pickDifficultyTier(CONTENT_TIERS, info.id);

  // Continuous pacing & density knobs anchored at grade-3, grade-10 (Normal), and insane
  const lifetimeMs =
    info.id === 'grade-10' ? 5500 : roundTo(interpolateDifficulty(10500, 5500, 2900, info.id), 100);

  const falsePenalty =
    info.id === 'grade-10' ? 125 : roundTo(interpolateDifficulty(25, 125, 325, info.id), 5);

  const speedMult =
    info.id === 'grade-10'
      ? 1.0
      : Number(interpolateDifficulty(0.35, 1.0, 1.7, info.id).toFixed(2));

  const populationScale =
    info.id === 'grade-10'
      ? 1.0
      : Number(interpolateDifficulty(0.62, 1.0, 1.36, info.id).toFixed(2));

  const validRatio =
    info.id === 'grade-10'
      ? 0.32
      : Number(interpolateDifficulty(0.44, 0.32, 0.22, info.id).toFixed(2));

  const timerScale =
    info.id === 'grade-10'
      ? 1.0
      : Number(interpolateDifficulty(1.5, 1.0, 0.72, info.id).toFixed(2));

  const classicValidCount =
    info.id === 'grade-10' ? 12 : Math.round(interpolateDifficulty(7, 12, 20, info.id));

  const classicDecoyCount =
    info.id === 'grade-10' ? 48 : Math.round(interpolateDifficulty(18, 48, 84, info.id));

  const fadeSec = (lifetimeMs / 1000).toFixed(1);
  const summary = `${tier.decoyBlurb} · ${fadeSec}s fade · -${falsePenalty} penalty`;

  return {
    id: info.id,
    label: info.label,
    shortLabel: info.shortLabel,
    rank: info.rank,
    tier: info.tier,
    summary,
    lifetimeMs,
    falsePenalty,
    speedMult,
    populationScale,
    validRatio,
    timerScale,
    decoyShift: tier.decoyShift,
    maxWordTier: tier.maxWordTier,
    maxWordLength: tier.maxWordLength,
    maxMathTier: tier.maxMathTier,
    tierBoost: tier.tierBoost,
    maxHearts: tier.maxHearts,
    classicValidCount,
    classicDecoyCount,
  };
}

/**
 * Precomputed lookup map of all 11 canonical difficulty configs.
 */
export const DIFFICULTY_CALIBRATION = Object.freeze(
  Object.fromEntries(
    DIFFICULTY_LEVELS.map((lvl) => [lvl.id, Object.freeze(getDifficultyConfig(lvl.id))])
  )
);

export { DEFAULT_DIFFICULTY, DIFFICULTY_LEVELS, normalizeDifficulty };
