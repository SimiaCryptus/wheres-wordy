/**
 * Scoring, Negative-Point Penalties, Streaks & Concurrent True/False Synergy Engine.
 */

export const SYNERGY_WINDOW_MS = 2000;
export const RAPID_BURST_WINDOW_MS = 1600;
export const TWIN_CONTRAST_WINDOW_MS = 3200;

export class ScoringEngine {
  /**
   * @param {{ falsePenalty?: number, allowNegative?: boolean }} [opts]
   */
  constructor(opts = {}) {
    this.falsePenalty = opts.falsePenalty ?? 125;
    this.allowNegative = Boolean(opts.allowNegative);
    this.reset();
  }

  reset() {
    this.score = 0;
    this.streak = 0;
    this.bestStreak = 0;
    this.validFound = 0;
    this.decoysStruck = 0;
    this.falsePositives = 0;
    this.falseNegatives = 0;
    this.missedValid = 0;
    this.synergyCount = 0;
    this.twinContrastCount = 0;
    this.powerupGauge = 0; // 0..100

    /** @type {number[]} recent valid match timestamps */
    this.recentValidTimes = [];
    /** @type {number} last valid match timestamp */
    this.lastValidTime = -Infinity;
    /** @type {number} last decoy strike timestamp */
    this.lastFalseStrikeTime = -Infinity;
    /** @type {Map<string, { type: 'valid' | 'decoy', timeMs: number }>} */
    this.recentTwins = new Map();
    /** @type {Array<{ clicked: string, correction: string, hint: string }>} */
    this.mistakeLog = [];
  }

  getStreakMultiplier() {
    if (this.streak >= 15) return 4;
    if (this.streak >= 10) return 3;
    if (this.streak >= 5) return 2;
    if (this.streak >= 3) return 1.5;
    return 1;
  }

  getAccuracy() {
    const total = this.validFound + this.decoysStruck + this.falsePositives + this.falseNegatives;
    if (total === 0) return 100;
    return Math.round(((this.validFound + this.decoysStruck) / total) * 100);
  }

  /**
   * Record collecting a valid word.
   * @param {object} word
   * @param {number} nowMs
   * @param {{ doubleInk?: boolean }} [flags]
   */
  recordValidCollect(word, nowMs, flags = {}) {
    this.streak += 1;
    if (this.streak > this.bestStreak) this.bestStreak = this.streak;
    this.validFound += 1;

    // Speed bonus if collected early in lifetime
    let speedMult = 1;
    let speedLabel = null;
    if (Number.isFinite(word.lifetimeMs) && word.lifetimeMs > 0) {
      const ratio = word.ageMs / word.lifetimeMs;
      if (ratio <= 0.28) {
        speedMult = 1.5;
        speedLabel = 'Fresh Catch!';
      } else if (ratio <= 0.55) {
        speedMult = 1.25;
      }
    }

    const base = 100 + 15 * word.text.length;
    const wordoMult = word.isWordo ? 2.5 : 1;
    const doubleMult = flags.doubleInk ? 2 : 1;
    const streakMult = this.getStreakMultiplier();
    let points = Math.round(base * speedMult * streakMult * wordoMult * doubleMult);

    const bonuses = [];
    let powerupEarned = Boolean(word.isWordo);
    let gaugeDelta = word.isWordo ? 50 : 18;

    // 1. Rapid Burst (concurrent true matches within window)
    this.recentValidTimes = this.recentValidTimes.filter((t) => nowMs - t <= RAPID_BURST_WINDOW_MS);
    this.recentValidTimes.push(nowMs);
    if (this.recentValidTimes.length >= 3) {
      points += 250;
      gaugeDelta += 35;
      bonuses.push({ label: 'Triple Sweep! +250', type: 'burst' });
      this.recentValidTimes = [];
    } else if (this.recentValidTimes.length === 2) {
      points += 100;
      gaugeDelta += 16;
      bonuses.push({ label: 'Double Catch! +100', type: 'burst' });
    }

    // 2. Concurrent True + False Synergy
    if (nowMs - this.lastFalseStrikeTime <= SYNERGY_WINDOW_MS) {
      points += 150;
      gaugeDelta += 45;
      this.synergyCount += 1;
      this.lastFalseStrikeTime = -Infinity;
      bonuses.push({ label: 'Sharp Eye Sync! +150', type: 'synergy' });
    }

    // 3. Twin Contrast Match
    if (word.twinId) {
      const prev = this.recentTwins.get(word.twinId);
      if (prev && prev.type === 'decoy' && nowMs - prev.timeMs <= TWIN_CONTRAST_WINDOW_MS) {
        points += 300;
        powerupEarned = true;
        this.twinContrastCount += 1;
        this.recentTwins.delete(word.twinId);
        bonuses.push({ label: 'Twin Contrast! +300', type: 'twin' });
      } else {
        this.recentTwins.set(word.twinId, { type: 'valid', timeMs: nowMs });
      }
    }

    this.lastValidTime = nowMs;
    this.score += points;
    this.powerupGauge += gaugeDelta;
    if (this.powerupGauge >= 100) {
      this.powerupGauge -= 100;
      powerupEarned = true;
    }

    return {
      delta: points,
      speedLabel,
      streak: this.streak,
      streakMult,
      bonuses,
      powerupEarned,
    };
  }

  /**
   * Record accurately Red-Pen striking a decoy word.
   * @param {object} word
   * @param {number} nowMs
   * @param {{ doubleInk?: boolean }} [flags]
   */
  recordDecoyStrike(word, nowMs, flags = {}) {
    this.streak += 1;
    if (this.streak > this.bestStreak) this.bestStreak = this.streak;
    this.decoysStruck += 1;

    const doubleMult = flags.doubleInk ? 2 : 1;
    let points = 25 * doubleMult;
    let gaugeDelta = 12;
    let powerupEarned = false;
    const bonuses = [];

    // Concurrent True + False Synergy
    if (nowMs - this.lastValidTime <= SYNERGY_WINDOW_MS) {
      points += 150;
      gaugeDelta += 45;
      this.synergyCount += 1;
      this.lastValidTime = -Infinity;
      bonuses.push({ label: 'Sharp Eye Sync! +150', type: 'synergy' });
    }

    // Twin Contrast Match
    if (word.twinId) {
      const prev = this.recentTwins.get(word.twinId);
      if (prev && prev.type === 'valid' && nowMs - prev.timeMs <= TWIN_CONTRAST_WINDOW_MS) {
        points += 300;
        powerupEarned = true;
        this.twinContrastCount += 1;
        this.recentTwins.delete(word.twinId);
        bonuses.push({ label: 'Twin Contrast! +300', type: 'twin' });
      } else {
        this.recentTwins.set(word.twinId, { type: 'decoy', timeMs: nowMs });
      }
    }

    this.lastFalseStrikeTime = nowMs;
    this.score += points;
    this.powerupGauge += gaugeDelta;
    if (this.powerupGauge >= 100) {
      this.powerupGauge -= 100;
      powerupEarned = true;
    }

    return {
      delta: points,
      streak: this.streak,
      bonuses,
      powerupEarned,
    };
  }

  /**
   * Record a false positive (clicked decoy) or false negative (struck valid word).
   * @param {object} word
   * @param {'false_positive' | 'false_negative'} kind
   * @param {{ shieldActive?: boolean }} [flags]
   */
  recordMistake(word, kind, flags = {}) {
    if (flags.shieldActive) {
      return {
        delta: 0,
        shielded: true,
        streak: this.streak,
        correction: word.correction || null,
      };
    }

    if (kind === 'false_positive') {
      this.falsePositives += 1;
      if (word.correction && this.mistakeLog.length < 12) {
        this.mistakeLog.push({
          clicked: word.text,
          correction: word.correction.word,
          hint: word.correction.hint,
        });
      }
    } else {
      this.falseNegatives += 1;
    }

    this.streak = 0;
    this.recentValidTimes = [];
    const delta = -this.falsePenalty;
    this.score = this.allowNegative ? this.score + delta : Math.max(0, this.score + delta);

    return {
      delta,
      shielded: false,
      streak: 0,
      correction: word.correction || null,
    };
  }

  recordMissedValid() {
    this.missedValid += 1;
    this.streak = 0;
  }
}
