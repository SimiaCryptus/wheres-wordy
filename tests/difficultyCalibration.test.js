import assert from 'node:assert/strict';
import test from 'node:test';
import { getDifficulty, normalizeGameDifficulty } from '../src/config/difficulties.js';
import { getDifficultyConfig } from '../src/difficultyConfig.js';
import { DIFFICULTY_LEVELS } from '../src/difficultySync.js';
import { GameState } from '../src/engine/gameState.js';
import { buildExclusionSet, DecoyGenerator } from '../src/words/decoyGenerator.js';

const GEN = new DecoyGenerator(buildExclusionSet());

test('getDifficultyConfig returns valid, finite, monotonic parameters across all 11 levels', () => {
  assert.equal(DIFFICULTY_LEVELS.length, 11);
  const configs = DIFFICULTY_LEVELS.map((lvl) => getDifficultyConfig(lvl.id));

  for (let i = 0; i < configs.length; i++) {
    const cfg = configs[i];
    assert.equal(cfg.id, DIFFICULTY_LEVELS[i].id);
    assert.equal(cfg.label, DIFFICULTY_LEVELS[i].label);
    assert.ok(Number.isFinite(cfg.lifetimeMs) && cfg.lifetimeMs > 0);
    assert.ok(Number.isFinite(cfg.falsePenalty) && cfg.falsePenalty > 0);
    assert.ok(Number.isFinite(cfg.speedMult) && cfg.speedMult > 0);
    assert.ok(Number.isFinite(cfg.populationScale) && cfg.populationScale > 0);
    assert.ok(Number.isFinite(cfg.validRatio) && cfg.validRatio > 0 && cfg.validRatio < 1);
    assert.ok(Number.isFinite(cfg.timerScale) && cfg.timerScale > 0);
    assert.ok(Number.isFinite(cfg.decoyShift));
    assert.ok(Number.isFinite(cfg.maxWordTier) && cfg.maxWordTier >= 1 && cfg.maxWordTier <= 4);
    assert.ok(Number.isFinite(cfg.maxMathTier) && cfg.maxMathTier >= 1 && cfg.maxMathTier <= 4);
    assert.ok(Number.isFinite(cfg.classicValidCount) && cfg.classicValidCount >= 5);
    assert.ok(Number.isFinite(cfg.classicDecoyCount) && cfg.classicDecoyCount >= 12);
    assert.ok(Number.isFinite(cfg.maxHearts) && cfg.maxHearts >= 2);
    assert.ok(typeof cfg.summary === 'string' && cfg.summary.length > 0);

    if (i > 0) {
      const prev = configs[i - 1];
      assert.ok(
        cfg.lifetimeMs < prev.lifetimeMs,
        `lifetimeMs should decrease: ${prev.id}=${prev.lifetimeMs} -> ${cfg.id}=${cfg.lifetimeMs}`
      );
      assert.ok(
        cfg.falsePenalty > prev.falsePenalty,
        `falsePenalty should increase: ${prev.id}=${prev.falsePenalty} -> ${cfg.id}=${cfg.falsePenalty}`
      );
      assert.ok(
        cfg.speedMult > prev.speedMult,
        `speedMult should increase: ${prev.id}=${prev.speedMult} -> ${cfg.id}=${cfg.speedMult}`
      );
      assert.ok(
        cfg.populationScale > prev.populationScale,
        `populationScale should increase: ${prev.id}=${prev.populationScale} -> ${cfg.id}=${cfg.populationScale}`
      );
      assert.ok(
        cfg.validRatio < prev.validRatio,
        `validRatio should decrease: ${prev.id}=${prev.validRatio} -> ${cfg.id}=${cfg.validRatio}`
      );
      assert.ok(
        cfg.timerScale < prev.timerScale,
        `timerScale should decrease: ${prev.id}=${prev.timerScale} -> ${cfg.id}=${cfg.timerScale}`
      );
      assert.ok(cfg.decoyShift >= prev.decoyShift, `decoyShift monotonic at ${cfg.id}`);
      assert.ok(cfg.maxWordTier >= prev.maxWordTier, `maxWordTier monotonic at ${cfg.id}`);
      assert.ok(cfg.maxMathTier >= prev.maxMathTier, `maxMathTier monotonic at ${cfg.id}`);
      assert.ok(cfg.tierBoost >= prev.tierBoost, `tierBoost monotonic at ${cfg.id}`);
      assert.ok(
        cfg.classicValidCount >= prev.classicValidCount,
        `classicValidCount monotonic at ${cfg.id}`
      );
      assert.ok(
        cfg.classicDecoyCount > prev.classicDecoyCount,
        `classicDecoyCount strictly increases at ${cfg.id}`
      );
      assert.ok(cfg.maxHearts <= prev.maxHearts, `maxHearts monotonic at ${cfg.id}`);
    }
  }
});

test('grade-10 preserves exact original Normal gameplay baseline', () => {
  const normal = getDifficultyConfig('grade-10');
  assert.equal(normal.id, 'grade-10');
  assert.equal(normal.label, 'Grade 10 (Normal)');
  assert.equal(normal.lifetimeMs, 5500);
  assert.equal(normal.falsePenalty, 125);
  assert.equal(normal.speedMult, 1.0);
  assert.equal(normal.populationScale, 1.0);
  assert.equal(normal.validRatio, 0.32);
  assert.equal(normal.timerScale, 1.0);
  assert.equal(normal.decoyShift, 0);
  assert.equal(normal.maxWordTier, 4);
  assert.equal(normal.maxWordLength, null);
  assert.equal(normal.maxMathTier, 4);
  assert.equal(normal.tierBoost, 0);
  assert.equal(normal.maxHearts, 5);
  assert.equal(normal.classicValidCount, 12);
  assert.equal(normal.classicDecoyCount, 48);
});

test('legacy difficulty aliases normalize cleanly while preserving custom', () => {
  assert.equal(normalizeGameDifficulty('easy'), 'grade-6');
  assert.equal(normalizeGameDifficulty('normal'), 'grade-10');
  assert.equal(normalizeGameDifficulty('hard'), 'hard');
  assert.equal(normalizeGameDifficulty('expert'), 'very-hard');
  assert.equal(normalizeGameDifficulty('custom'), 'custom');
  assert.equal(getDifficulty('normal').id, 'grade-10');
  assert.equal(getDifficulty('expert').id, 'very-hard');
});

test('GameState enforces Grade 3 word length caps, timer scaling, and runs all 11 levels cleanly', () => {
  const gs = new GameState(GEN);

  gs.startRound({ mode: 'campaign', stage: 6, diff: 'grade-3', seed: 'G3TEST' });
  const g3Valid = gs.words.filter((w) => w.isValid);
  assert.ok(g3Valid.length >= 3);
  for (const w of g3Valid) {
    assert.ok(w.text.length <= 6, `Grade 3 valid word "${w.text}" should be <= 6 chars`);
  }
  const g3Time = gs.timeLeftMs;

  gs.startRound({ mode: 'campaign', stage: 6, diff: 'grade-10', seed: 'G10TEST' });
  const g10Time = gs.timeLeftMs;
  assert.equal(g10Time, 90000);
  assert.ok(g3Time > g10Time, `Grade 3 timer (${g3Time}) should exceed Grade 10 (${g10Time})`);

  gs.startRound({ mode: 'campaign', stage: 6, diff: 'insane', seed: 'INSTEST' });
  assert.ok(gs.timeLeftMs < g10Time, 'Insane timer should be tighter than Grade 10');

  // Verify every canonical level boots in both Words and Math modes without error
  for (const lvl of DIFFICULTY_LEVELS) {
    gs.startRound({
      mode: 'campaign',
      stage: 3,
      diff: lvl.id,
      content: 'words',
      seed: `W-${lvl.id}`,
    });
    gs.step(32);
    assert.equal(gs.status, 'playing');
    assert.ok(gs.words.length > 0);

    gs.startRound({
      mode: 'campaign',
      stage: 3,
      diff: lvl.id,
      content: 'math',
      seed: `M-${lvl.id}`,
    });
    gs.step(32);
    assert.equal(gs.status, 'playing');
    assert.ok(gs.words.length > 0);
  }
});
