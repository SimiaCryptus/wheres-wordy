import { CURATED_MISSPELLINGS } from './misspellings.js';
import { WordMarkovModel } from './markovModel.js';
import { VALID_TIER_1, VALID_TIER_2, VALID_TIER_3, VALID_TIER_4 } from './validPools.js';

/**
 * Common UK English spellings and ambiguous variants that must NEVER be
 * spawned as decoys so international players are never unfairly penalized.
 */
const UK_AND_SAFE_EXCLUSIONS = [
  'COLOUR',
  'COLOURS',
  'FAVOUR',
  'FAVOURS',
  'FAVOURITE',
  'HONOUR',
  'HUMOUR',
  'LABOUR',
  'NEIGHBOUR',
  'FLAVOUR',
  'HARBOUR',
  'RUMOUR',
  'SAVOUR',
  'VALOUR',
  'VIGOUR',
  'CENTRE',
  'THEATRE',
  'METRE',
  'LITRE',
  'FIBRE',
  'LUSTRE',
  'MEAGRE',
  'SABRE',
  'SOMBRE',
  'SPECTRE',
  'DEFENCE',
  'OFFENCE',
  'LICENCE',
  'PRACTISE',
  'ANALYSE',
  'ORGANISE',
  'REALISE',
  'RECOGNISE',
  'APOLOGISE',
  'CRITICISE',
  'EMPHASISE',
  'MEMORISE',
  'CATALOGUE',
  'DIALOGUE',
  'EPILOGUE',
  'PROLOGUE',
  'TRAVELLED',
  'TRAVELLING',
  'CANCELLED',
  'CANCELLING',
  'JEWELLERY',
  'JUDGEMENT',
  'GREY',
  'PLOUCH',
  'PLOUGH',
  'CHEQUE',
  'TYRE',
  'ALUMINIUM',
  'SKILFUL',
  'FULFIL',
  'ENROL',
  'INSTAL',
  'PYJAMAS',
  'AEROPLANE',
  'MANOEUVRE',
  'PAEDIATRIC',
  'OEDEMA',
  'PROGRAMME',
];

const GOBBLE_CLUSTERS = [
  'QX',
  'ZX',
  'XJ',
  'BK',
  'VT',
  'PF',
  'ZR',
  'KQ',
  'FZ',
  'VX',
  'BZ',
  'GK',
  'PZ',
  'WQ',
  'JX',
  'KV',
  'MZ',
  'TX',
  'ZQ',
  'XK',
];

const GOBBLE_LETTERS = 'QXZKVJBFPGMWYDRTLNSHAEIOU';

/**
 * Build the exclusion Set from raw newline-delimited dictionary text + all
 * valid pools + UK spelling exclusions.
 * @param {string} [rawDictText='']
 * @returns {Set<string>}
 */
export function buildExclusionSet(rawDictText = '') {
  const set = new Set();
  if (rawDictText) {
    const lines = rawDictText.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const w = lines[i].trim().toUpperCase();
      if (w.length >= 2) set.add(w);
    }
  }
  for (const w of [
    ...VALID_TIER_1,
    ...VALID_TIER_2,
    ...VALID_TIER_3,
    ...VALID_TIER_4,
    ...UK_AND_SAFE_EXCLUSIONS,
  ]) {
    set.add(w);
  }
  return set;
}

/**
 * Simple Levenshtein distance for short strings.
 * @param {string} a
 * @param {string} b
 * @returns {number}
 */
export function levenshtein(a, b) {
  const m = a.length;
  const n = b.length;
  const dp = new Uint8Array(n + 1);
  for (let j = 0; j <= n; j++) dp[j] = j;
  for (let i = 1; i <= m; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= n; j++) {
      const tmp = dp[j];
      if (a[i - 1] === b[j - 1]) {
        dp[j] = prev;
      } else {
        dp[j] = 1 + Math.min(prev, dp[j], dp[j - 1]);
      }
      prev = tmp;
    }
  }
  return dp[n];
}

export class DecoyGenerator {
  /**
   * @param {Set<string>} exclusionSet
   */
  constructor(exclusionSet) {
    this.exclusionSet = exclusionSet;
    this.markov = new WordMarkovModel(3).train([...VALID_TIER_1, ...VALID_TIER_2]);
    // Filter curated misspellings so none ever collide with exclusionSet
    this.safeMisspellings = CURATED_MISSPELLINGS.map((entry) => ({
      word: entry.word,
      hint: entry.hint,
      typos: entry.typos.filter((t) => !this.exclusionSet.has(t)),
    })).filter((entry) => entry.typos.length > 0);
  }

  /**
   * Returns true if candidate is strictly safe to use as a decoy.
   * @param {string} candidate
   * @returns {boolean}
   */
  isSafeDecoy(candidate) {
    if (!candidate || candidate.length < 4 || candidate.length > 13) return false;
    if (!/^[A-Z]+$/.test(candidate)) return false;
    if (this.exclusionSet.has(candidate)) return false;
    // Also reject trivial plural/ed/ing forms of excluded words
    if (candidate.endsWith('S') && this.exclusionSet.has(candidate.slice(0, -1))) return false;
    return true;
  }

  /**
   * Tier 1: Obviously invalid gobbledygook.
   * @param {() => number} rng
   * @param {number} [minLen=5]
   * @param {number} [maxLen=8]
   * @returns {{ text: string, decoyType: 'gobbledygook', correction: null }}
   */
  generateGobbledygook(rng, minLen = 5, maxLen = 8) {
    for (let attempt = 0; attempt < 40; attempt++) {
      const targetLen = minLen + Math.floor(rng() * (maxLen - minLen + 1));
      let out = GOBBLE_CLUSTERS[Math.floor(rng() * GOBBLE_CLUSTERS.length)];
      while (out.length < targetLen) {
        if (rng() < 0.35 && out.length + 2 <= targetLen) {
          out += GOBBLE_CLUSTERS[Math.floor(rng() * GOBBLE_CLUSTERS.length)];
        } else {
          // Bias toward first half of GOBBLE_LETTERS (rare/hard consonants)
          const idx = Math.floor(Math.pow(rng(), 1.45) * GOBBLE_LETTERS.length);
          out += GOBBLE_LETTERS[idx];
        }
      }
      out = out.slice(0, targetLen);
      if (this.isSafeDecoy(out)) {
        return { text: out, decoyType: 'gobbledygook', correction: null };
      }
    }
    return { text: 'QXJZPK', decoyType: 'gobbledygook', correction: null };
  }

  /**
   * Tier 2: Pronounceable Markov pseudo-word ("jabberwocky").
   * @param {() => number} rng
   * @param {number} [minLen=5]
   * @param {number} [maxLen=9]
   * @returns {{ text: string, decoyType: 'pseudo', correction: null }}
   */
  generatePseudoWord(rng, minLen = 5, maxLen = 9) {
    for (let attempt = 0; attempt < 50; attempt++) {
      const candidate = this.markov.generate(rng, minLen, maxLen);
      if (!candidate) continue;
      if (!this.isSafeDecoy(candidate)) continue;
      // Avoid triple identical letters like AAA
      if (/(.)\1\1/.test(candidate)) continue;
      return { text: candidate, decoyType: 'pseudo', correction: null };
    }
    return this.generateGobbledygook(rng, minLen, maxLen);
  }

  /**
   * Tier 3: Curated common English misspelling.
   * @param {() => number} rng
   * @returns {{ text: string, decoyType: 'misspelling', correction: { word: string, hint: string } }}
   */
  generateCuratedMisspelling(rng) {
    const entry = this.safeMisspellings[Math.floor(rng() * this.safeMisspellings.length)];
    const typo = entry.typos[Math.floor(rng() * entry.typos.length)];
    return {
      text: typo,
      decoyType: 'misspelling',
      correction: { word: entry.word, hint: entry.hint },
    };
  }

  /**
   * Pick a curated Twin Contrast pair: a valid word + one of its safe misspellings.
   * @param {() => number} rng
   * @returns {{ valid: string, decoy: string, hint: string }}
   */
  pickTwinContrast(rng) {
    const entry = this.safeMisspellings[Math.floor(rng() * this.safeMisspellings.length)];
    const typo = entry.typos[Math.floor(rng() * entry.typos.length)];
    return { valid: entry.word, decoy: typo, hint: entry.hint };
  }

  /**
   * Tier 4: Algorithmic single-edit near-miss typo of a real word.
   * @param {() => number} rng
   * @param {string[]} sourcePool
   * @returns {{ text: string, decoyType: 'nearmiss', correction: { word: string, hint: string } }}
   */
  generateNearMiss(rng, sourcePool = VALID_TIER_2) {
    const vowelSwap = { A: 'E', E: 'A', I: 'E', O: 'U', U: 'O' };
    for (let attempt = 0; attempt < 40; attempt++) {
      const base = sourcePool[Math.floor(rng() * sourcePool.length)];
      if (!base || base.length < 5) continue;
      const mode = Math.floor(rng() * 4);
      let mutated = '';
      if (mode === 0) {
        // Adjacent interior transposition
        const idx = 1 + Math.floor(rng() * (base.length - 3));
        if (base[idx] === base[idx + 1]) continue;
        mutated = base.slice(0, idx) + base[idx + 1] + base[idx] + base.slice(idx + 2);
      } else if (mode === 1) {
        // Vowel confusion
        const vowelIndices = [];
        for (let i = 1; i < base.length - 1; i++) {
          if (vowelSwap[base[i]]) vowelIndices.push(i);
        }
        if (vowelIndices.length === 0) continue;
        const idx = vowelIndices[Math.floor(rng() * vowelIndices.length)];
        mutated = base.slice(0, idx) + vowelSwap[base[idx]] + base.slice(idx + 1);
      } else if (mode === 2) {
        // Double-letter drop or spurious consonant double
        const dblIdx = base.search(/([A-Z])\1/);
        if (dblIdx >= 0) {
          mutated = base.slice(0, dblIdx) + base.slice(dblIdx + 1);
        } else {
          const idx = 1 + Math.floor(rng() * (base.length - 2));
          mutated = base.slice(0, idx) + base[idx] + base.slice(idx);
        }
      } else {
        // Drop an interior letter
        const idx = 2 + Math.floor(rng() * (base.length - 3));
        mutated = base.slice(0, idx) + base.slice(idx + 1);
      }
      if (mutated && mutated !== base && this.isSafeDecoy(mutated)) {
        return {
          text: mutated,
          decoyType: 'nearmiss',
          correction: { word: base, hint: `Spelled ${base}` },
        };
      }
    }
    return this.generateCuratedMisspelling(rng);
  }

  /**
   * Sample a decoy according to weighted mix { gobbledygook, pseudo, misspelling, nearmiss }.
   * @param {() => number} rng
   * @param {{ gobbledygook?: number, pseudo?: number, misspelling?: number, nearmiss?: number }} weights
   */
  generateByWeights(rng, weights) {
    const g = weights.gobbledygook || 0;
    const p = weights.pseudo || 0;
    const m = weights.misspelling || 0;
    const n = weights.nearmiss || 0;
    const total = g + p + m + n || 1;
    let r = rng() * total;
    if ((r -= g) < 0) return this.generateGobbledygook(rng);
    if ((r -= p) < 0) return this.generatePseudoWord(rng);
    if ((r -= m) < 0) return this.generateCuratedMisspelling(rng);
    return this.generateNearMiss(rng);
  }
}
