/**
 * Difficulty presets (standardized 11-level Cognotik scale) + comprehensive
 * Custom difficulty schema & sanitizer.
 */

import {
  DEFAULT_DIFFICULTY,
  DIFFICULTY_CALIBRATION,
  DIFFICULTY_LEVELS,
  getDifficultyConfig,
  normalizeDifficulty,
} from '../difficultyConfig.js';

export const CUSTOM_BOUNDS = {
  populationScale: { min: 0.5, max: 1.8, step: 0.1, default: 1.0 },
  quota: { min: 5, max: 40, step: 1, default: 15 },
  lifetimeMs: { min: 2000, max: 12000, step: 500, default: 5500 },
  durationSec: { min: 30, max: 180, step: 5, default: 70 },
  speedMult: { min: 0, max: 2.0, step: 0.1, default: 1.0 },
  complexity: { min: 1, max: 4, step: 1, default: 2 },
  falsePenalty: { min: 0, max: 400, step: 25, default: 125 },
  validRatio: { min: 0.15, max: 0.65, step: 0.05, default: 0.32 },
  collisions: { default: true },
};

export const DEFAULT_CUSTOM_PARAMS = {
  populationScale: CUSTOM_BOUNDS.populationScale.default,
  quota: CUSTOM_BOUNDS.quota.default,
  lifetimeMs: CUSTOM_BOUNDS.lifetimeMs.default,
  durationSec: CUSTOM_BOUNDS.durationSec.default,
  speedMult: CUSTOM_BOUNDS.speedMult.default,
  complexity: CUSTOM_BOUNDS.complexity.default,
  falsePenalty: CUSTOM_BOUNDS.falsePenalty.default,
  validRatio: CUSTOM_BOUNDS.validRatio.default,
  collisions: CUSTOM_BOUNDS.collisions.default,
};

function clampNum(val, bound) {
  const n = Number(val);
  if (!Number.isFinite(n)) return bound.default;
  const clamped = Math.max(bound.min, Math.min(bound.max, n));
  return Number((Math.round(clamped / bound.step) * bound.step).toFixed(2));
}

/**
 * Validate and clamp untrusted custom difficulty parameters.
 * @param {Partial<typeof DEFAULT_CUSTOM_PARAMS>} [raw={}]
 */
export function sanitizeCustomParams(raw = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    populationScale: clampNum(src.populationScale, CUSTOM_BOUNDS.populationScale),
    quota: Math.round(clampNum(src.quota, CUSTOM_BOUNDS.quota)),
    lifetimeMs: Math.round(clampNum(src.lifetimeMs, CUSTOM_BOUNDS.lifetimeMs)),
    durationSec: Math.round(clampNum(src.durationSec, CUSTOM_BOUNDS.durationSec)),
    speedMult: clampNum(src.speedMult, CUSTOM_BOUNDS.speedMult),
    complexity: Math.round(clampNum(src.complexity, CUSTOM_BOUNDS.complexity)),
    falsePenalty: Math.round(clampNum(src.falsePenalty, CUSTOM_BOUNDS.falsePenalty)),
    validRatio: clampNum(src.validRatio, CUSTOM_BOUNDS.validRatio),
    collisions:
      src.collisions === undefined ? CUSTOM_BOUNDS.collisions.default : Boolean(src.collisions),
  };
}

const COMPLEXITY_LABELS = {
  1: 'Simple',
  2: 'Standard',
  3: 'Tricky',
  4: 'Master',
};

export function formatCustomSummary(raw) {
  const c = sanitizeCustomParams(raw);
  const pct = Math.round(c.validRatio * 100);
  const life = (c.lifetimeMs / 1000).toFixed(1);
  return `${pct}% true · ${life}s fade · ${COMPLEXITY_LABELS[c.complexity]} · ${c.populationScale.toFixed(1)}× crowd · -${c.falsePenalty} penalty`;
}

const CUSTOM_DIFFICULTY = {
  id: 'custom',
  label: 'Custom',
  shortLabel: 'Custom',
  summary: formatCustomSummary(DEFAULT_CUSTOM_PARAMS),
  lifetimeMs: DEFAULT_CUSTOM_PARAMS.lifetimeMs,
  falsePenalty: DEFAULT_CUSTOM_PARAMS.falsePenalty,
  speedMult: DEFAULT_CUSTOM_PARAMS.speedMult,
  populationScale: DEFAULT_CUSTOM_PARAMS.populationScale,
  validRatio: DEFAULT_CUSTOM_PARAMS.validRatio,
  timerScale: 1.0,
  decoyShift: 0,
  maxWordTier: DEFAULT_CUSTOM_PARAMS.complexity,
  maxWordLength: null,
  maxMathTier: DEFAULT_CUSTOM_PARAMS.complexity,
  tierBoost: 0,
  maxHearts: 5,
  classicValidCount: DEFAULT_CUSTOM_PARAMS.quota,
  classicDecoyCount: Math.round(
    DEFAULT_CUSTOM_PARAMS.quota *
      ((1 - DEFAULT_CUSTOM_PARAMS.validRatio) / DEFAULT_CUSTOM_PARAMS.validRatio)
  ),
};

export const DIFFICULTIES = {
  ...DIFFICULTY_CALIBRATION,
  custom: CUSTOM_DIFFICULTY,
};

export const DIFFICULTY_ORDER = [...DIFFICULTY_LEVELS.map((l) => l.id), 'custom'];

/**
 * Normalize a difficulty ID while preserving `'custom'`.
 * @param {string} [raw]
 */
export function normalizeGameDifficulty(raw) {
  if (typeof raw === 'string' && raw.trim().toLowerCase() === 'custom') {
    return 'custom';
  }
  return normalizeDifficulty(raw || DEFAULT_DIFFICULTY);
}

/**
 * Resolve effective difficulty parameters (applying customParams when id === 'custom').
 * @param {string} id
 * @param {Partial<typeof DEFAULT_CUSTOM_PARAMS>} [customParams]
 */
export function getDifficulty(id, customParams) {
  const normId = normalizeGameDifficulty(id);
  if (normId === 'custom') {
    const c = sanitizeCustomParams(customParams);
    const totalClassic = Math.max(18, Math.round(54 * c.populationScale));
    const classicValidCount = Math.max(
      4,
      Math.min(totalClassic - 4, Math.round(totalClassic * c.validRatio))
    );
    const classicDecoyCount = Math.max(8, totalClassic - classicValidCount);
    return {
      id: 'custom',
      label: 'Custom',
      shortLabel: 'Custom',
      summary: formatCustomSummary(c),
      lifetimeMs: c.lifetimeMs,
      falsePenalty: c.falsePenalty,
      speedMult: c.speedMult,
      populationScale: c.populationScale,
      validRatio: c.validRatio,
      timerScale: 1.0,
      decoyShift: 0,
      maxWordTier: c.complexity,
      maxWordLength: null,
      maxMathTier: c.complexity,
      tierBoost: 0,
      maxHearts: 5,
      complexity: c.complexity,
      quota: c.quota,
      durationSec: c.durationSec,
      collisions: c.collisions,
      classicValidCount,
      classicDecoyCount,
    };
  }
  return getDifficultyConfig(normId);
}
