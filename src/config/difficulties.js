/**
 * Difficulty presets + comprehensive Custom difficulty schema & sanitizer.
 */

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

export const DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: 'Easy',
    summary: 'Gobbledygook decoys · 7.5s fade · -75 penalty',
    lifetimeMs: 7500,
    falsePenalty: 75,
    speedMult: 0.72,
    populationScale: 0.82,
    validRatio: 0.36,
    decoyShift: -1,
    classicValidCount: 10,
    classicDecoyCount: 34,
  },
  normal: {
    id: 'normal',
    label: 'Normal',
    summary: 'Mixed pseudo-words & typos · 5.5s fade · -125 penalty',
    lifetimeMs: 5500,
    falsePenalty: 125,
    speedMult: 1.0,
    populationScale: 1.0,
    validRatio: 0.32,
    decoyShift: 0,
    classicValidCount: 12,
    classicDecoyCount: 48,
  },
  hard: {
    id: 'hard',
    label: 'Hard',
    summary: 'Common misspellings · 4.4s fade · -175 penalty',
    lifetimeMs: 4400,
    falsePenalty: 175,
    speedMult: 1.25,
    populationScale: 1.15,
    validRatio: 0.28,
    decoyShift: 1,
    classicValidCount: 15,
    classicDecoyCount: 60,
  },
  expert: {
    id: 'expert',
    label: 'Expert',
    summary: 'Subtle typos · 3.6s fade · -250 penalty · fast physics',
    lifetimeMs: 3600,
    falsePenalty: 250,
    speedMult: 1.48,
    populationScale: 1.25,
    validRatio: 0.25,
    decoyShift: 2,
    classicValidCount: 18,
    classicDecoyCount: 72,
  },
  custom: {
    id: 'custom',
    label: 'Custom',
    summary: formatCustomSummary(DEFAULT_CUSTOM_PARAMS),
    lifetimeMs: DEFAULT_CUSTOM_PARAMS.lifetimeMs,
    falsePenalty: DEFAULT_CUSTOM_PARAMS.falsePenalty,
    speedMult: DEFAULT_CUSTOM_PARAMS.speedMult,
    populationScale: DEFAULT_CUSTOM_PARAMS.populationScale,
    validRatio: DEFAULT_CUSTOM_PARAMS.validRatio,
    decoyShift: 0,
    classicValidCount: DEFAULT_CUSTOM_PARAMS.quota,
    classicDecoyCount: Math.round(
      DEFAULT_CUSTOM_PARAMS.quota *
        ((1 - DEFAULT_CUSTOM_PARAMS.validRatio) / DEFAULT_CUSTOM_PARAMS.validRatio)
    ),
  },
};

export const DIFFICULTY_ORDER = ['easy', 'normal', 'hard', 'expert', 'custom'];

/**
 * Resolve effective difficulty parameters (applying customParams when id === 'custom').
 * @param {string} id
 * @param {Partial<typeof DEFAULT_CUSTOM_PARAMS>} [customParams]
 */
export function getDifficulty(id, customParams) {
  if (id === 'custom') {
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
      summary: formatCustomSummary(c),
      lifetimeMs: c.lifetimeMs,
      falsePenalty: c.falsePenalty,
      speedMult: c.speedMult,
      populationScale: c.populationScale,
      validRatio: c.validRatio,
      decoyShift: 0,
      complexity: c.complexity,
      quota: c.quota,
      durationSec: c.durationSec,
      collisions: c.collisions,
      classicValidCount,
      classicDecoyCount,
    };
  }
  return DIFFICULTIES[id] || DIFFICULTIES.normal;
}
