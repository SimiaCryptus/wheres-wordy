import {
  DEFAULT_CUSTOM_PARAMS,
  getDifficulty,
  normalizeGameDifficulty,
  sanitizeCustomParams,
} from '../config/difficulties.js';
import { DEFAULT_DIFFICULTY } from '../difficultySync.js';
import { getStage, STAGES } from '../config/stages.js';
import { hitTestWord, stepPhysics } from './physics.js';
import { PowerupManager } from './powerups.js';
import { createPRNG, getDailySeed, randomSeedString } from './prng.js';
import { ScoringEngine } from './scoring.js';
import { WordSpawner } from './spawner.js';
import { resetEntityIds } from './wordEntity.js';

/**
 * Headless, deterministic GameState controller for Where's Wordo.
 * Emits structured events via `onEvent(evt)` so Canvas VFX, SFX, and HUD stay decoupled.
 */
export class GameState {
  /**
   * @param {import('../words/decoyGenerator.js').DecoyGenerator} decoyGenerator
   * @param {(evt: object) => void} [onEvent]
   */
  constructor(decoyGenerator, onEvent = () => {}) {
    this.decoyGenerator = decoyGenerator;
    this.onEvent = onEvent;

    this.mode = 'campaign'; // 'campaign' | 'endless' | 'daily'
    this.content = 'words'; // 'words' | 'math'
    this.classic = false;
    this.diffId = DEFAULT_DIFFICULTY;
    this.customParams = { ...DEFAULT_CUSTOM_PARAMS };
    this.stageNum = 1;
    this.seed = 'WORDO';
    this.comfortTilt = true;

    this.status = 'welcome'; // 'welcome' | 'playing' | 'paused' | 'won' | 'lost'
    this.bounds = { left: 12, top: 12, right: 800, bottom: 600 };

    /** @type {object[]} */
    this.words = [];
    this.elapsedMs = 0;
    this.timeLeftMs = 60000;
    this.quota = 12;
    this.hearts = 5;
    this.maxHearts = 5;
    this.wave = 1;
    this.spawnTimerMs = 0;
    this.wordoCooldownMs = 24000;
    this.lastSecondWarned = -1;

    this.scoring = new ScoringEngine();
    this.powerups = new PowerupManager();
    this.rng = createPRNG(this.seed);
    this.spawner = new WordSpawner(this.decoyGenerator, this.rng);
  }

  /**
   * Configure and start a new round.
   * @param {object} [opts]
   */
  startRound(opts = {}) {
    this.mode = opts.mode || this.mode;
    this.content =
      opts.content === 'math' ? 'math' : opts.content === 'words' ? 'words' : this.content;
    this.classic = opts.classic !== undefined ? Boolean(opts.classic) : this.classic;
    this.diffId = opts.diff ? normalizeGameDifficulty(opts.diff) : this.diffId;
    if (opts.customParams) {
      this.customParams = sanitizeCustomParams(opts.customParams);
    }
    this.stageNum = opts.stage ? Number(opts.stage) : this.stageNum;
    if (opts.bounds) this.bounds = { ...opts.bounds };

    if (this.mode === 'daily') {
      this.seed = opts.seed || getDailySeed();
      this.stageNum = 4;
    } else {
      this.seed = opts.seed || randomSeedString();
    }

    const diff = this.getActiveDifficulty();
    const stage = this.getActiveStage();

    resetEntityIds();
    this.rng = createPRNG(
      `${this.seed}:${this.mode}:${this.stageNum}:${this.diffId}:${this.classic}:${this.content}`
    );
    this.spawner = new WordSpawner(this.decoyGenerator, this.rng);
    this.scoring = new ScoringEngine({ falsePenalty: diff.falsePenalty });
    this.powerups.reset();

    this.words = [];
    this.elapsedMs = 0;
    this.wave = 1;
    this.maxHearts = diff.maxHearts ?? 5;
    this.hearts = this.maxHearts;
    this.spawnTimerMs = 0;
    this.wordoCooldownMs = 22000;
    this.lastSecondWarned = -1;
    this.status = 'playing';

    if (this.classic) {
      const page = this.spawner.generateClassicPage(this.bounds, stage, diff, {
        content: this.content,
      });
      this.words = page.words;
      this.quota = page.validCount;
      this.timeLeftMs = Infinity;
    } else {
      this.quota = this.mode === 'endless' ? Infinity : stage.quota;
      const timerScale = diff.timerScale ?? 1.0;
      this.timeLeftMs =
        this.mode === 'endless' ? Infinity : Math.round(stage.durationSec * timerScale * 1000);
      this._seedInitialCrowd();
    }

    this.onEvent({ type: 'roundStart', mode: this.mode, stage: stage.id, classic: this.classic });
  }

  getActiveDifficulty() {
    return getDifficulty(this.diffId, this.customParams);
  }

  getActiveStage() {
    const base =
      this.mode === 'endless'
        ? getStage(Math.min(STAGES.length, 1 + Math.floor((this.wave - 1) / 2)))
        : getStage(this.stageNum);

    if (this.diffId !== 'custom') return base;

    const c = sanitizeCustomParams(this.customParams);
    const weightsByComplexity = {
      1: { gobbledygook: 1.0, pseudo: 0, misspelling: 0, nearmiss: 0 },
      2: { gobbledygook: 0.25, pseudo: 0.6, misspelling: 0.15, nearmiss: 0 },
      3: { gobbledygook: 0, pseudo: 0.15, misspelling: 0.7, nearmiss: 0.15 },
      4: { gobbledygook: 0, pseudo: 0, misspelling: 0.65, nearmiss: 0.35 },
    };
    const tiersByComplexity = {
      1: [1, 1],
      2: [1, 2],
      3: [2, 3],
      4: [3, 4],
    };
    return {
      ...base,
      durationSec: c.durationSec,
      quota: c.quota,
      validTiers: tiersByComplexity[c.complexity] || [1, 2],
      decoyWeights: weightsByComplexity[c.complexity] || weightsByComplexity[2],
      driftSpeed: c.speedMult <= 0 ? 0 : Math.max(base.driftSpeed, 42),
      rotateSpeed: c.speedMult <= 0 ? 0 : Math.max(base.rotateSpeed, 0.22),
      collisions: Boolean(c.collisions && c.speedMult > 0),
    };
  }

  setBounds(bounds) {
    this.bounds = { ...bounds };
  }

  pause() {
    if (this.status === 'playing') {
      this.status = 'paused';
      this.onEvent({ type: 'paused' });
    }
  }

  resume() {
    if (this.status === 'paused') {
      this.status = 'playing';
      this.onEvent({ type: 'resumed' });
    }
  }

  _targetPopulation() {
    const stage = this.getActiveStage();
    const diff = this.getActiveDifficulty();
    const area = Math.max(
      1,
      (this.bounds.right - this.bounds.left) * (this.bounds.bottom - this.bounds.top)
    );
    const areaFactor = Math.max(0.55, Math.min(1.25, area / 460000));
    return Math.max(12, Math.round(stage.basePop * diff.populationScale * areaFactor));
  }

  _seedInitialCrowd() {
    const stage = this.getActiveStage();
    const diff = this.getActiveDifficulty();
    const target = Math.min(this._targetPopulation(), 16);
    const initialValid = Math.max(3, Math.round(target * diff.validRatio));

    for (let i = 0; i < initialValid; i++) {
      const w = this.spawner.spawnValid(this.words, this.bounds, stage, diff, {
        content: this.content,
      });
      // Stagger initial age slightly so all words don't expire simultaneously
      w.ageMs = Math.floor(this.rng() * 1400);
      this.words.push(w);
    }
    for (let i = initialValid; i < target; i++) {
      const d = this.spawner.spawnDecoy(this.words, this.bounds, stage, diff, {
        content: this.content,
      });
      d.ageMs = Math.floor(this.rng() * 1600);
      this.words.push(d);
    }
  }

  /**
   * Advance simulation by dtMs milliseconds.
   * @param {number} dtMs
   */
  step(dtMs) {
    if (this.status !== 'playing') return;
    const clampedMs = Math.min(Math.max(dtMs, 0), 50);
    this.elapsedMs += clampedMs;

    // Powerup timers
    this.powerups.step(clampedMs);
    const frozen = this.powerups.isFrozen();

    // Countdown timer (Campaign & Daily)
    if (!this.classic && Number.isFinite(this.timeLeftMs)) {
      if (!frozen) {
        this.timeLeftMs = Math.max(0, this.timeLeftMs - clampedMs);
      }
      const secsLeft = Math.ceil(this.timeLeftMs / 1000);
      if (secsLeft <= 10 && secsLeft > 0 && secsLeft !== this.lastSecondWarned) {
        this.lastSecondWarned = secsLeft;
        this.onEvent({ type: 'timeTick', secsLeft });
      }
      if (this.timeLeftMs <= 0) {
        this.status = this.scoring.validFound >= this.quota ? 'won' : 'lost';
        this.onEvent({ type: 'roundEnd', outcome: this.status, reason: 'time' });
        return;
      }
    }

    // Update word ages, shake timers, and expirations
    const stage = this.getActiveStage();
    const diff = this.getActiveDifficulty();

    for (let i = this.words.length - 1; i >= 0; i--) {
      const w = this.words[i];
      if (w.shakeMs > 0) w.shakeMs = Math.max(0, w.shakeMs - clampedMs);
      if (w.highlightMs > 0) w.highlightMs = Math.max(0, w.highlightMs - clampedMs);

      if (w.state !== 'active') {
        this.words.splice(i, 1);
        continue;
      }

      if (!frozen) {
        w.ageMs += clampedMs;
      }

      if (Number.isFinite(w.lifetimeMs) && w.ageMs >= w.lifetimeMs) {
        w.state = 'expired';
        if (w.isValid) {
          this.scoring.recordMissedValid();
          this.onEvent({ type: 'validExpired', word: w });
          if (this.mode === 'endless') {
            this.hearts = Math.max(0, this.hearts - 1);
            if (this.hearts <= 0) {
              this.status = 'lost';
              this.onEvent({ type: 'roundEnd', outcome: 'lost', reason: 'hearts' });
              return;
            }
          }
        }
        this.words.splice(i, 1);
      }
    }

    // Physics step (motion, rotation, OBB collisions)
    if (!this.classic && !frozen) {
      const contacts = stepPhysics(this.words, clampedMs / 1000, this.bounds, {
        collisions: stage.collisions,
        windGusts: stage.windGusts,
        comfortTilt: this.comfortTilt,
        timeSec: this.elapsedMs / 1000,
      });
      if (contacts.length > 0) {
        this.onEvent({ type: 'collisions', contacts });
      }
    }

    // Continuous spawner (Signature modes only)
    if (!this.classic) {
      this._stepSpawner(clampedMs, stage, diff);
    }
  }

  _stepSpawner(dtMs, stage, diff) {
    this.spawnTimerMs -= dtMs;
    this.wordoCooldownMs -= dtMs;

    const activeValid = this.words.filter((w) => w.state === 'active' && w.isValid).length;
    const targetPop = this._targetPopulation();

    // Immediate valid floor enforcement
    if (activeValid < 2) {
      const w = this.spawner.spawnValid(this.words, this.bounds, stage, diff, {
        content: this.content,
      });
      this.words.push(w);
      this.onEvent({ type: 'wordSpawn', word: w });
    }

    if (this.spawnTimerMs <= 0 && this.words.length < targetPop) {
      this.spawnTimerMs = Math.max(240, Math.round(520 / diff.speedMult));

      // Golden Wordo periodic spawn
      if (this.wordoCooldownMs <= 0) {
        this.wordoCooldownMs = 26000 + Math.floor(this.rng() * 10000);
        const wordo = this.spawner.spawnValid(this.words, this.bounds, stage, diff, {
          isWordo: true,
          content: this.content,
        });
        this.words.push(wordo);
        this.onEvent({ type: 'wordoSpawn', word: wordo });
        return;
      }

      // Twin Contrast spawn
      if (
        stage.twinChance > 0 &&
        this.words.length + 2 <= targetPop &&
        this.rng() < stage.twinChance
      ) {
        const pair = this.spawner.spawnTwinPair(this.words, this.bounds, stage, diff, {
          content: this.content,
        });
        if (pair.length === 2) {
          this.words.push(...pair);
          this.onEvent({ type: 'twinSpawn', words: pair });
          return;
        }
      }

      const currentValidRatio = activeValid / Math.max(1, this.words.length);
      const shouldSpawnValid = currentValidRatio < diff.validRatio;
      const entity = shouldSpawnValid
        ? this.spawner.spawnValid(this.words, this.bounds, stage, diff, { content: this.content })
        : this.spawner.spawnDecoy(this.words, this.bounds, stage, diff, { content: this.content });
      this.words.push(entity);
      this.onEvent({ type: 'wordSpawn', word: entity });
    }
  }

  /**
   * Handle a player interaction at world coordinates (x, y).
   * @param {number} x
   * @param {number} y
   * @param {'collect' | 'strike'} action
   * @param {{ isTouch?: boolean }} [opts]
   */
  handlePointAction(x, y, action = 'collect', opts = {}) {
    if (this.status !== 'playing') return null;

    // Hit test top-most word first (reverse draw order)
    for (let i = this.words.length - 1; i >= 0; i--) {
      const w = this.words[i];
      if (w.state !== 'active') continue;
      if (w.ageMs < 90 && !this.classic) continue; // Ignore accidental clicks mid-spawn
      if (hitTestWord(w, x, y, Boolean(opts.isTouch))) {
        return this.interactWithWord(w, action);
      }
    }
    return null;
  }

  /**
   * Interact directly with a specific word entity (also used by keyboard nav).
   * @param {object} word
   * @param {'collect' | 'strike'} action
   */
  interactWithWord(word, action = 'collect') {
    if (this.status !== 'playing' || !word || word.state !== 'active') return null;

    const flags = {
      doubleInk: this.powerups.isDoubleInkActive(),
    };

    if (action === 'collect') {
      if (word.isValid) {
        word.state = 'collected';
        const res = this.scoring.recordValidCollect(word, this.elapsedMs, flags);

        // Endless wave progression + heart recovery every 15 streak
        if (this.mode === 'endless') {
          this.wave = 1 + Math.floor(this.scoring.validFound / 10);
          if (
            this.scoring.streak > 0 &&
            this.scoring.streak % 15 === 0 &&
            this.hearts < this.maxHearts
          ) {
            this.hearts += 1;
            this.onEvent({ type: 'heartGained', hearts: this.hearts });
          }
        }

        if (res.powerupEarned && !this.classic) {
          const granted = this.powerups.grantRandom(this.rng);
          this.onEvent({ type: 'powerupGranted', ...granted, x: word.x, y: word.y });
        }

        this.onEvent({ type: 'validCollected', word, result: res });

        // Check Clean Sweep bonus (Signature modes)
        if (
          !this.classic &&
          !this.words.some((other) => other.state === 'active' && other.isValid)
        ) {
          this.scoring.score += 100;
          this.onEvent({ type: 'cleanSweep', bonus: 100, x: word.x, y: word.y });
        }

        // Check stage clear / classic win
        if (Number.isFinite(this.quota) && this.scoring.validFound >= this.quota) {
          // Time bonus in timed modes
          if (Number.isFinite(this.timeLeftMs) && this.timeLeftMs > 0) {
            const timeBonus = Math.round((this.timeLeftMs / 1000) * 15);
            this.scoring.score += timeBonus;
            this.onEvent({ type: 'timeBonus', bonus: timeBonus });
          }
          this.status = 'won';
          this.onEvent({ type: 'roundEnd', outcome: 'won', reason: 'quota' });
        }
        return { kind: 'valid_collect', word, result: res };
      } else {
        // False positive!
        const shielded = this.powerups.consumeShield();
        const res = this.scoring.recordMistake(word, 'false_positive', { shieldActive: shielded });
        word.shakeMs = 260;
        this.onEvent({ type: 'falsePositive', word, result: res });

        if (!shielded && this.mode === 'endless') {
          this.hearts = Math.max(0, this.hearts - 1);
          if (this.hearts <= 0) {
            this.status = 'lost';
            this.onEvent({ type: 'roundEnd', outcome: 'lost', reason: 'hearts' });
          }
        }
        return { kind: 'false_positive', word, result: res };
      }
    }

    // action === 'strike' (Red-Pen Strike)
    if (!word.isValid) {
      word.state = 'struck';
      const res = this.scoring.recordDecoyStrike(word, this.elapsedMs, flags);
      if (res.powerupEarned && !this.classic) {
        const granted = this.powerups.grantRandom(this.rng);
        this.onEvent({ type: 'powerupGranted', ...granted, x: word.x, y: word.y });
      }
      this.onEvent({ type: 'decoyStruck', word, result: res });
      return { kind: 'decoy_strike', word, result: res };
    } else {
      // Struck a valid word -> false negative penalty
      const shielded = this.powerups.consumeShield();
      const res = this.scoring.recordMistake(word, 'false_negative', { shieldActive: shielded });
      word.shakeMs = 260;
      this.onEvent({ type: 'falseNegative', word, result: res });
      if (!shielded && this.mode === 'endless') {
        this.hearts = Math.max(0, this.hearts - 1);
        if (this.hearts <= 0) {
          this.status = 'lost';
          this.onEvent({ type: 'roundEnd', outcome: 'lost', reason: 'hearts' });
        }
      }
      return { kind: 'false_negative', word, result: res };
    }
  }

  /**
   * Trigger a slotted powerup (index 0..2).
   * @param {number} slotIdx
   */
  usePowerupSlot(slotIdx) {
    if (this.status !== 'playing' || this.classic) return null;
    const id = this.powerups.activate(slotIdx);
    if (!id) return null;

    if (id === 'purge') {
      const decoys = this.words.filter((w) => w.state === 'active' && !w.isValid);
      const toRemove = Math.ceil(decoys.length * 0.5);
      const purged = [];
      for (let i = 0; i < toRemove && i < decoys.length; i++) {
        decoys[i].state = 'struck';
        purged.push(decoys[i]);
      }
      this.onEvent({ type: 'powerupActivated', id, purged });
    } else if (id === 'doubleInk') {
      const stage = this.getActiveStage();
      const diff = this.getActiveDifficulty();
      const wordo = this.spawner.spawnValid(this.words, this.bounds, stage, diff, {
        isWordo: true,
        content: this.content,
      });
      this.words.push(wordo);
      this.onEvent({ type: 'powerupActivated', id, wordo });
    } else {
      this.onEvent({ type: 'powerupActivated', id });
    }
    return id;
  }

  /**
   * Remove a valid word claimed first by a remote player in Communal Classic Hunt.
   * Returns the removed word entity if present, else null.
   * @param {string} text
   */
  applyRemoteClaim(text) {
    const upper = String(text || '').toUpperCase();
    const target = this.words.find((w) => w.state === 'active' && w.isValid && w.text === upper);
    if (!target) return null;
    target.state = 'collected';
    this.onEvent({ type: 'remoteClaimed', word: target });

    // If no active valid words remain on a Classic communal page, finish the round
    if (this.classic && !this.words.some((w) => w.state === 'active' && w.isValid)) {
      this.status = 'won';
      this.onEvent({ type: 'roundEnd', outcome: 'won', reason: 'communal_complete' });
    }
    return target;
  }

  /**
   * Inject sneaky misspelling decoys onto the playfield (Typo Sabotage Duel).
   * @param {number} [count=2]
   */
  injectSabotageTypos(count = 2) {
    if (this.status !== 'playing') return [];
    const stage = this.getActiveStage();
    const diff = this.getActiveDifficulty();
    const added = [];
    for (let i = 0; i < count; i++) {
      const decoy =
        this.content === 'math'
          ? this.spawner.mathGenerator.generateFalse(this.rng, 3)
          : this.decoyGenerator.generateCuratedMisspelling(this.rng);
      const entity = this.spawner.spawnDecoy(this.words, this.bounds, stage, diff, {
        forcedDecoy: decoy,
        content: this.content,
      });
      entity.shakeMs = 220;
      this.words.push(entity);
      added.push(entity);
    }
    this.onEvent({ type: 'sabotageReceived', words: added });
    return added;
  }

  /**
   * Compute 1–3 star rating on stage victory.
   */
  getStarRating() {
    if (this.status !== 'won') return 0;
    const acc = this.scoring.getAccuracy();
    if (acc >= 92 && this.scoring.missedValid <= 2) return 3;
    if (acc >= 78) return 2;
    return 1;
  }
}
