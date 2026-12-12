import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_CUSTOM_PARAMS,
  formatCustomSummary,
  getDifficulty,
  sanitizeCustomParams,
} from '../src/config/difficulties.js';
import { GameState } from '../src/engine/gameState.js';
import { buildExclusionSet, DecoyGenerator } from '../src/words/decoyGenerator.js';

const GEN = new DecoyGenerator(buildExclusionSet());

test('sanitizeCustomParams clamps out-of-range inputs and falls back on NaN', () => {
  const c = sanitizeCustomParams({
    populationScale: 99,
    quota: -5,
    lifetimeMs: 500,
    durationSec: 999,
    speedMult: -2,
    complexity: 9,
    falsePenalty: 999,
    validRatio: 0.99,
    collisions: false,
  });

  assert.equal(c.populationScale, 1.8);
  assert.equal(c.quota, 5);
  assert.equal(c.lifetimeMs, 2000);
  assert.equal(c.durationSec, 180);
  assert.equal(c.speedMult, 0);
  assert.equal(c.complexity, 4);
  assert.equal(c.falsePenalty, 400);
  assert.equal(c.validRatio, 0.65);
  assert.equal(c.collisions, false);

  const fallback = sanitizeCustomParams({ populationScale: 'bogus', quota: NaN });
  assert.equal(fallback.populationScale, DEFAULT_CUSTOM_PARAMS.populationScale);
  assert.equal(fallback.quota, DEFAULT_CUSTOM_PARAMS.quota);
});

test('getDifficulty("custom", params) resolves Classic counts and summary string', () => {
  const d = getDifficulty('custom', {
    populationScale: 1.5,
    validRatio: 0.5,
    lifetimeMs: 8000,
    complexity: 3,
    falsePenalty: 200,
  });

  assert.equal(d.id, 'custom');
  assert.equal(d.lifetimeMs, 8000);
  assert.equal(d.falsePenalty, 200);
  assert.equal(d.validRatio, 0.5);
  assert.ok(
    d.classicValidCount >= 35,
    `expected high valid count at 50% ratio, got ${d.classicValidCount}`
  );
  assert.match(formatCustomSummary(d), /50% true.*8\.0s fade.*Tricky.*-200 penalty/);
});

test('GameState honors Custom difficulty volume, timing, complexity, collisions, and true/false ratio', () => {
  const gs = new GameState(GEN);
  gs.startRound({
    mode: 'campaign',
    content: 'words',
    diff: 'custom',
    seed: 'CUST1',
    customParams: {
      populationScale: 1.4,
      quota: 25,
      lifetimeMs: 9000,
      durationSec: 120,
      speedMult: 0,
      complexity: 1,
      falsePenalty: 300,
      validRatio: 0.6,
      collisions: false,
    },
  });

  assert.equal(gs.quota, 25);
  assert.equal(gs.timeLeftMs, 120000);
  assert.equal(gs.scoring.falsePenalty, 300);

  const stage = gs.getActiveStage();
  assert.equal(stage.driftSpeed, 0);
  assert.equal(stage.collisions, false);
  assert.equal(stage.decoyWeights.gobbledygook, 1);

  const validRatioActual = gs.words.filter((w) => w.isValid).length / gs.words.length;
  assert.ok(validRatioActual >= 0.5, `expected ~60% valid words, got ${validRatioActual}`);

  // Also verify Math Mode + Custom Classic Page composition
  gs.startRound({
    classic: true,
    content: 'math',
    diff: 'custom',
    seed: 'CUSTMATH',
    customParams: { populationScale: 1.0, validRatio: 0.2, complexity: 4 },
  });
  assert.equal(gs.content, 'math');
  assert.equal(gs.classic, true);
  assert.equal(gs.words.filter((w) => w.isValid).length, gs.quota);
});
