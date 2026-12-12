/**
 * Deterministic seeded PRNG (FNV-1a hash + mulberry32).
 */

/**
 * Hash an arbitrary string or number seed into a 32-bit unsigned integer.
 * @param {string | number} seed
 * @returns {number}
 */
export function hashSeed(seed) {
  const str = String(seed ?? 'wordo');
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Create a deterministic mulberry32 PRNG returning floats in [0, 1).
 * @param {string | number} seed
 * @returns {() => number}
 */
export function createPRNG(seed) {
  let a = hashSeed(seed) || 1;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Get today's local YYYY-MM-DD string for Daily Crowd mode.
 * @param {Date} [now=new Date()]
 * @returns {string}
 */
export function getDailySeed(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Generate a short random alphanumeric seed string.
 * @returns {string}
 */
export function randomSeedString() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}
