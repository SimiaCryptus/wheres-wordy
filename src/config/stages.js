/**
 * 6 handcrafted Campaign stages progressing from static gobbledygook to
 * colliding misspelling crowds.
 */

export const STAGES = [
  {
    id: 1,
    name: 'The Quiet Page',
    backdrop: 'library',
    subtitle: 'Simple words vs. gobbledygook · Static crowd',
    durationSec: 60,
    quota: 12,
    validTiers: [1, 1],
    decoyWeights: { gobbledygook: 1.0, pseudo: 0, misspelling: 0, nearmiss: 0 },
    driftSpeed: 0,
    rotateSpeed: 0,
    collisions: false,
    windGusts: false,
    twinChance: 0,
    basePop: 22,
    maxTiltDeg: 8,
  },
  {
    id: 2,
    name: 'Paper Breeze',
    backdrop: 'street',
    subtitle: 'Gentle drifting words · Early pseudo-words',
    durationSec: 65,
    quota: 15,
    validTiers: [1, 2],
    decoyWeights: { gobbledygook: 0.55, pseudo: 0.45, misspelling: 0, nearmiss: 0 },
    driftSpeed: 26,
    rotateSpeed: 0,
    collisions: false,
    windGusts: false,
    twinChance: 0.06,
    basePop: 24,
    maxTiltDeg: 10,
  },
  {
    id: 3,
    name: 'Swirling Ink',
    backdrop: 'carnival',
    subtitle: 'Drifting & rotating words · Pseudo-words & light typos',
    durationSec: 70,
    quota: 18,
    validTiers: [1, 2],
    decoyWeights: { gobbledygook: 0.15, pseudo: 0.55, misspelling: 0.25, nearmiss: 0.05 },
    driftSpeed: 36,
    rotateSpeed: 0.28,
    collisions: false,
    windGusts: false,
    twinChance: 0.14,
    basePop: 26,
    maxTiltDeg: 22,
  },
  {
    id: 4,
    name: 'Bumper Press',
    backdrop: 'printshop',
    subtitle: 'Colliding word tiles · Common misspellings',
    durationSec: 75,
    quota: 20,
    validTiers: [2, 3],
    decoyWeights: { gobbledygook: 0.05, pseudo: 0.35, misspelling: 0.45, nearmiss: 0.15 },
    driftSpeed: 48,
    rotateSpeed: 0.36,
    collisions: true,
    windGusts: false,
    twinChance: 0.22,
    basePop: 28,
    maxTiltDeg: 26,
  },
  {
    id: 5,
    name: "Proofreader's Rush",
    backdrop: 'newsroom',
    subtitle: 'Tricky spellings · Frequent Twin Contrasts & collisions',
    durationSec: 80,
    quota: 22,
    validTiers: [2, 3],
    decoyWeights: { gobbledygook: 0, pseudo: 0.12, misspelling: 0.68, nearmiss: 0.2 },
    driftSpeed: 58,
    rotateSpeed: 0.45,
    collisions: true,
    windGusts: false,
    twinChance: 0.3,
    basePop: 30,
    maxTiltDeg: 28,
  },
  {
    id: 6,
    name: 'Typo Tornado',
    backdrop: 'cosmos',
    subtitle: 'Master vocabulary · Collisions & swirling wind gusts',
    durationSec: 90,
    quota: 25,
    validTiers: [3, 4],
    decoyWeights: { gobbledygook: 0, pseudo: 0.05, misspelling: 0.65, nearmiss: 0.3 },
    driftSpeed: 72,
    rotateSpeed: 0.6,
    collisions: true,
    windGusts: true,
    twinChance: 0.34,
    basePop: 32,
    maxTiltDeg: 32,
  },
];

export function getStage(stageNum) {
  const idx = Math.max(0, Math.min(STAGES.length - 1, (Number(stageNum) || 1) - 1));
  return STAGES[idx];
}

/**
 * Shift stage decoy weights by difficulty decoyShift (-1..+2).
 * @param {object} stage
 * @param {number} decoyShift
 */
export function getEffectiveDecoyWeights(stage, decoyShift = 0) {
  if (decoyShift === 0 && stage.decoyWeights) {
    return { ...stage.decoyWeights };
  }
  const targetIdx = Math.max(0, Math.min(STAGES.length - 1, stage.id - 1 + decoyShift));
  return { ...STAGES[targetIdx].decoyWeights };
}
