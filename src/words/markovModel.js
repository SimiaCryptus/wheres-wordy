/**
 * Lightweight Order-N character Markov model for generating pronounceable
 * pseudo-words ("jabberwocky" decoys). Inspired by games/wordsearch's MarkovModel.
 */

const START = '^';
const END = '$';

export class WordMarkovModel {
  /**
   * @param {number} [order=3]
   */
  constructor(order = 3) {
    this.order = order;
    /** @type {Map<string, Map<string, number>>} */
    this.table = new Map();
    /** @type {Map<string, number>} */
    this.totals = new Map();
  }

  /**
   * @param {string} ctx
   * @param {string} ch
   */
  _bump(ctx, ch) {
    let row = this.table.get(ctx);
    if (!row) {
      row = new Map();
      this.table.set(ctx, row);
    }
    row.set(ch, (row.get(ch) || 0) + 1);
    this.totals.set(ctx, (this.totals.get(ctx) || 0) + 1);
  }

  /**
   * Train on an array of uppercase English words.
   * @param {string[]} words
   */
  train(words) {
    const prefix = START.repeat(this.order);
    for (const raw of words) {
      const w = raw
        .trim()
        .toUpperCase()
        .replace(/[^A-Z]/g, '');
      if (w.length < 3) continue;
      const padded = prefix + w + END;
      for (let i = this.order; i < padded.length; i++) {
        const ch = padded[i];
        for (let k = 1; k <= this.order; k++) {
          const ctx = padded.slice(i - k, i);
          this._bump(ctx, ch);
        }
      }
    }
    return this;
  }

  /**
   * Sample next character given context using deterministic rng().
   * @param {string} context
   * @param {() => number} rng
   * @returns {string}
   */
  sampleNext(context, rng) {
    let ctx = context.slice(-this.order);
    while (ctx.length > 0 && !this.table.has(ctx)) {
      ctx = ctx.slice(1);
    }
    const row = this.table.get(ctx);
    const total = this.totals.get(ctx) || 0;
    if (!row || total === 0) return END;
    let r = rng() * total;
    for (const [ch, count] of row) {
      r -= count;
      if (r <= 0) return ch;
    }
    return END;
  }

  /**
   * Generate a pronounceable candidate string of length [minLen..maxLen].
   * @param {() => number} rng
   * @param {number} [minLen=5]
   * @param {number} [maxLen=9]
   * @returns {string | null}
   */
  generate(rng, minLen = 5, maxLen = 9) {
    let buf = START.repeat(this.order);
    for (let step = 0; step < maxLen + 2; step++) {
      const next = this.sampleNext(buf, rng);
      if (next === END) break;
      buf += next;
      const word = buf.slice(this.order);
      if (word.length >= maxLen) break;
    }
    const result = buf.slice(this.order);
    if (result.length < minLen || result.length > maxLen) return null;
    if (!/[AEIOUY]/.test(result)) return null;
    return result;
  }
}
