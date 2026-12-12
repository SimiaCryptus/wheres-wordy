/**
 * WordEntity data model representing an individual word pill in the crowd.
 */

let nextEntityId = 1;

export function resetEntityIds() {
  nextEntityId = 1;
}

const FONT_STYLES = ['sans', 'serif', 'slab', 'mono'];
const BADGE_SHAPES = ['pill', 'ticket', 'ribbon', 'card'];

/**
 * Estimate word pill dimensions in logical CSS pixels (works headlessly in Node
 * without requiring a Canvas 2D context, and stays tight in the browser).
 * @param {string} text
 * @param {number} fontSize
 * @returns {{ width: number, height: number, halfW: number, halfH: number }}
 */
export function measureWordBox(text, fontSize) {
  const charW = fontSize * 0.64;
  const padX = Math.max(12, fontSize * 0.68);
  const padY = Math.max(8, fontSize * 0.42);
  const width = Math.max(64, Math.round(text.length * charW + padX * 2));
  const height = Math.max(30, Math.round(fontSize + padY * 2));
  return {
    width,
    height,
    halfW: width * 0.5,
    halfH: height * 0.5,
  };
}

/**
 * Create a new WordEntity.
 * @param {object} opts
 */
export function createWordEntity(opts) {
  const fontSize = opts.fontSize || 19;
  const box = measureWordBox(opts.text, fontSize);
  const mass = Math.max(1, (box.width * box.height) / 2400);
  return {
    id: nextEntityId++,
    text: opts.text,
    isValid: Boolean(opts.isValid),
    isWordo: Boolean(opts.isWordo), // Special striped-badge "Wordo" bonus valid word
    decoyType: opts.decoyType || null, // 'gobbledygook' | 'pseudo' | 'misspelling' | 'nearmiss'
    correction: opts.correction || null, // { word, hint }
    twinId: opts.twinId || null, // Shared pair ID for Twin Contrast events
    x: opts.x || 0,
    y: opts.y || 0,
    vx: opts.vx || 0,
    vy: opts.vy || 0,
    angle: opts.angle || 0,
    omega: opts.omega || 0,
    fontSize,
    fontStyle: opts.fontStyle || FONT_STYLES[0],
    badgeShape: opts.badgeShape || BADGE_SHAPES[0],
    colorVariant: opts.colorVariant || 0, // 0..3 subtle tint variation
    width: box.width,
    height: box.height,
    halfW: box.halfW,
    halfH: box.halfH,
    mass,
    invMass: 1 / mass,
    ageMs: 0,
    lifetimeMs: opts.lifetimeMs || 5500, // Infinity in Classic mode
    state: 'active', // 'active' | 'collected' | 'struck' | 'expired'
    shakeMs: 0,
    highlightMs: 0,
  };
}

/**
 * Compute current pop-in scale and fade opacity for a word entity.
 * @param {object} w
 * @returns {{ scale: number, opacity: number, remainingRatio: number, isWarning: boolean }}
 */
export function getWordVisualPhase(w) {
  if (!Number.isFinite(w.lifetimeMs)) {
    const popT = Math.min(1, w.ageMs / 220);
    const scale = popT < 1 ? 0.25 + 0.83 * Math.sin(popT * Math.PI * 0.65) : 1;
    return { scale, opacity: popT, remainingRatio: 1, isWarning: false };
  }
  const progress = Math.max(0, Math.min(1, w.ageMs / w.lifetimeMs));
  const remainingRatio = 1 - progress;
  let scale = 1;
  let opacity = 1;
  if (w.ageMs < 220) {
    const t = w.ageMs / 220;
    // Spring overshoot 0.2 -> 1.07 -> 1.0
    scale = t < 0.7 ? 0.2 + (t / 0.7) * 0.87 : 1.07 - ((t - 0.7) / 0.3) * 0.07;
    opacity = Math.min(1, t * 1.4);
  } else if (progress > 0.75) {
    const fadeT = (progress - 0.75) / 0.25;
    opacity = Math.max(0.22, 1 - fadeT * 0.78);
    scale = 1 - fadeT * 0.08;
  }
  return {
    scale,
    opacity,
    remainingRatio,
    isWarning: progress > 0.75,
  };
}

export { FONT_STYLES, BADGE_SHAPES };
