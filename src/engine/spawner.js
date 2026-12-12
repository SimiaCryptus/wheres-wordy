import { getEffectiveDecoyWeights } from '../config/stages.js';
import { MathGenerator } from '../words/mathGenerator.js';
import { getValidPool } from '../words/validPools.js';
import { testObbCollision } from './physics.js';
import { BADGE_SHAPES, createWordEntity, FONT_STYLES } from './wordEntity.js';

/**
 * WordSpawner manages fair crowd population, non-overlapping placement,
 * Twin Contrast pairs, Golden Wordo spawns, and Classic Static Page generation.
 */
export class WordSpawner {
  /**
   * @param {import('../words/decoyGenerator.js').DecoyGenerator} decoyGenerator
   * @param {() => number} rng
   */
  constructor(decoyGenerator, rng, mathGenerator = new MathGenerator()) {
    this.decoyGenerator = decoyGenerator;
    this.mathGenerator = mathGenerator;
    this.rng = rng;
    this.twinCounter = 1;
  }

  _pick(arr) {
    return arr[Math.floor(this.rng() * arr.length)];
  }

  /**
   * Find a spawn position inside bounds that avoids overlapping existing active words.
   * @param {object} candidateEntity
   * @param {object[]} existingWords
   * @param {{ left: number, top: number, right: number, bottom: number }} bounds
   * @param {number} [attempts=18]
   */
  _placeEntity(candidateEntity, existingWords, bounds, attempts = 18) {
    const padX = candidateEntity.halfW + 14;
    const padY = candidateEntity.halfH + 14;
    const minX = bounds.left + padX;
    const maxX = Math.max(minX + 1, bounds.right - padX);
    const minY = bounds.top + padY;
    const maxY = Math.max(minY + 1, bounds.bottom - padY);

    let bestX = minX + this.rng() * (maxX - minX);
    let bestY = minY + this.rng() * (maxY - minY);
    let bestOverlaps = Infinity;

    for (let i = 0; i < attempts; i++) {
      const x = minX + this.rng() * (maxX - minX);
      const y = minY + this.rng() * (maxY - minY);
      candidateEntity.x = x;
      candidateEntity.y = y;

      let overlaps = 0;
      for (let j = 0; j < existingWords.length; j++) {
        const other = existingWords[j];
        if (other.state !== 'active') continue;
        if (testObbCollision(candidateEntity, other, 8).collided) {
          overlaps++;
        }
      }
      if (overlaps === 0) {
        return true;
      }
      if (overlaps < bestOverlaps) {
        bestOverlaps = overlaps;
        bestX = x;
        bestY = y;
      }
    }

    candidateEntity.x = bestX;
    candidateEntity.y = bestY;
    return bestOverlaps === 0;
  }

  /**
   * Build motion + styling properties for a new entity based on stage & difficulty.
   */
  _styleAndMotion(stage, diff, isClassic, compact) {
    const baseFont = compact ? 15 : 18;
    const fontSize = baseFont + Math.floor(this.rng() * (compact ? 5 : 7));
    const fontStyle = this._pick(FONT_STYLES);
    const badgeShape = this._pick(BADGE_SHAPES);
    const colorVariant = Math.floor(this.rng() * 4);

    if (isClassic) {
      const tilt = ((this.rng() * 2 - 1) * 5 * Math.PI) / 180;
      return {
        fontSize,
        fontStyle,
        badgeShape,
        colorVariant,
        vx: 0,
        vy: 0,
        angle: tilt,
        omega: 0,
        lifetimeMs: Infinity,
      };
    }

    const spd = stage.driftSpeed * diff.speedMult * (0.7 + this.rng() * 0.6);
    const dir = this.rng() * Math.PI * 2;
    const maxTiltRad = ((stage.maxTiltDeg || 8) * Math.PI) / 180;
    const angle = (this.rng() * 2 - 1) * maxTiltRad * 0.7;
    const omega =
      stage.rotateSpeed > 0
        ? (this.rng() < 0.5 ? -1 : 1) *
          stage.rotateSpeed *
          diff.speedMult *
          (0.6 + this.rng() * 0.7)
        : 0;

    // Slight variance in lifetime so words stagger organically
    const lifetimeMs = Math.round(diff.lifetimeMs * (0.85 + this.rng() * 0.35));

    return {
      fontSize,
      fontStyle,
      badgeShape,
      colorVariant,
      vx: Math.cos(dir) * spd,
      vy: Math.sin(dir) * spd,
      angle,
      omega,
      lifetimeMs,
    };
  }

  /**
   * Spawn a single valid word (or Golden Wordo) into the crowd.
   */
  spawnValid(existingWords, bounds, stage, diff, opts = {}) {
    const activeTexts = new Set(
      existingWords.filter((w) => w.state === 'active').map((w) => w.text)
    );
    const isMath = opts.content === 'math';
    let text = opts.forcedText || null;
    if (!text) {
      const boost = diff.tierBoost || 0;
      if (isMath) {
        const maxCap = diff.maxMathTier ?? 4;
        const minTier = Math.min(maxCap, Math.max(1, stage.validTiers[0] + boost));
        const maxTier = Math.min(maxCap, Math.max(minTier, stage.validTiers[1] + boost));
        for (let i = 0; i < 20; i++) {
          const cand = this.mathGenerator.generateValid(this.rng, minTier, maxTier).text;
          if (!activeTexts.has(cand)) {
            text = cand;
            break;
          }
        }
        if (!text) {
          text = this.mathGenerator.generateValid(this.rng, minTier, maxTier).text;
        }
      } else {
        const maxCap = diff.maxWordTier ?? 4;
        const minTier = Math.min(maxCap, Math.max(1, stage.validTiers[0] + boost));
        const maxTier = Math.min(maxCap, Math.max(minTier, stage.validTiers[1] + boost));
        const rawPool = getValidPool(minTier, maxTier);
        const filtered = diff.maxWordLength
          ? rawPool.filter((w) => w.length <= diff.maxWordLength)
          : rawPool;
        const pool = filtered.length > 0 ? filtered : rawPool;
        for (let i = 0; i < 30; i++) {
          const candidate = this._pick(pool);
          if (!activeTexts.has(candidate)) {
            text = candidate;
            break;
          }
        }
        if (!text) text = this._pick(pool);
      }
    }

    const compact = bounds.right - bounds.left < 560;
    const sm = this._styleAndMotion(stage, diff, Boolean(opts.isClassic), compact);
    const entity = createWordEntity({
      text,
      isValid: true,
      isWordo: Boolean(opts.isWordo),
      twinId: opts.twinId || null,
      ...sm,
      fontStyle: isMath ? (this.rng() < 0.5 ? 'mono' : 'sans') : sm.fontStyle,
      lifetimeMs: opts.isWordo ? Math.round(sm.lifetimeMs * 1.15) : sm.lifetimeMs,
    });
    this._placeEntity(entity, existingWords, bounds);
    return entity;
  }

  /**
   * Spawn a single decoy word (or false math statement) according to effective stage + difficulty.
   */
  spawnDecoy(existingWords, bounds, stage, diff, opts = {}) {
    const activeTexts = new Set(
      existingWords.filter((w) => w.state === 'active').map((w) => w.text)
    );
    const isMath = opts.content === 'math';
    let decoy = opts.forcedDecoy || null;

    if (!decoy) {
      if (isMath) {
        const maxCap = diff.maxMathTier ?? 4;
        const effTier = Math.max(1, Math.min(maxCap, stage.validTiers[1] + (diff.decoyShift || 0)));
        for (let i = 0; i < 20; i++) {
          const cand = this.mathGenerator.generateFalse(this.rng, effTier);
          if (!activeTexts.has(cand.text)) {
            decoy = cand;
            break;
          }
        }
        if (!decoy) decoy = this.mathGenerator.generateFalse(this.rng, effTier);
      } else {
        const weights = getEffectiveDecoyWeights(stage, diff.decoyShift);
        for (let i = 0; i < 20; i++) {
          const cand = this.decoyGenerator.generateByWeights(this.rng, weights);
          if (!activeTexts.has(cand.text)) {
            decoy = cand;
            break;
          }
        }
        if (!decoy) decoy = this.decoyGenerator.generateByWeights(this.rng, weights);
      }
    }

    const compact = bounds.right - bounds.left < 560;
    const sm = this._styleAndMotion(stage, diff, Boolean(opts.isClassic), compact);
    const entity = createWordEntity({
      text: decoy.text,
      isValid: false,
      decoyType: decoy.decoyType,
      correction: decoy.correction || null,
      twinId: opts.twinId || null,
      ...sm,
      fontStyle: isMath ? (this.rng() < 0.5 ? 'mono' : 'sans') : sm.fontStyle,
    });
    this._placeEntity(entity, existingWords, bounds);
    return entity;
  }

  /**
   * Spawn a Twin Contrast pair (a valid word/equation + its false twin) together.
   */
  spawnTwinPair(existingWords, bounds, stage, diff, opts = {}) {
    const activeTexts = new Set(
      existingWords.filter((w) => w.state === 'active').map((w) => w.text)
    );
    const isMath = opts.content === 'math';
    let pair = null;
    if (isMath) {
      const maxCap = diff.maxMathTier ?? 4;
      const effTier = Math.max(1, Math.min(maxCap, stage.validTiers[1] + (diff.decoyShift || 0)));
      pair = this.mathGenerator.generateTwinContrast(this.rng, effTier);
    } else {
      for (let i = 0; i < 15; i++) {
        const cand = this.decoyGenerator.pickTwinContrast(this.rng);
        if (!activeTexts.has(cand.valid) && !activeTexts.has(cand.decoy)) {
          pair = cand;
          break;
        }
      }
    }
    if (!pair) return [];

    const twinId = `twin-${this.twinCounter++}`;
    const validEntity = this.spawnValid(existingWords, bounds, stage, diff, {
      forcedText: pair.valid,
      twinId,
      content: opts.content,
    });
    const decoyEntity = this.spawnDecoy([...existingWords, validEntity], bounds, stage, diff, {
      forcedDecoy: {
        text: pair.decoy,
        decoyType: 'misspelling',
        correction: { word: pair.valid, hint: pair.hint },
      },
      twinId,
      content: opts.content,
    });
    return [validEntity, decoyEntity];
  }

  /**
   * Generate a complete static Classic Mode page (exact validCount + decoyCount).
   */
  generateClassicPage(bounds, stage, diff, opts = {}) {
    const words = [];
    const compact = bounds.right - bounds.left < 560;
    const scale = compact ? 0.72 : 1;
    const validCount = Math.max(5, Math.round(diff.classicValidCount * scale));
    const decoyCount = Math.max(12, Math.round(diff.classicDecoyCount * scale));

    for (let i = 0; i < validCount; i++) {
      const w = this.spawnValid(words, bounds, stage, diff, {
        isClassic: true,
        isWordo: i === 0, // One striped Wordo hidden on every Classic page!
        content: opts.content,
      });
      words.push(w);
    }
    for (let i = 0; i < decoyCount; i++) {
      const d = this.spawnDecoy(words, bounds, stage, diff, {
        isClassic: true,
        content: opts.content,
      });
      words.push(d);
    }
    return { words, validCount };
  }
}
