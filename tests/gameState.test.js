import assert from 'node:assert/strict';
import test from 'node:test';
import { GameState } from '../src/engine/gameState.js';
import { buildExclusionSet, DecoyGenerator } from '../src/words/decoyGenerator.js';

const GEN = new DecoyGenerator(buildExclusionSet());

test('GameState is deterministic for identical seeds', () => {
  const a = new GameState(GEN);
  const b = new GameState(GEN);
  a.startRound({ mode: 'campaign', stage: 1, diff: 'normal', seed: 'WORDO42' });
  b.startRound({ mode: 'campaign', stage: 1, diff: 'normal', seed: 'WORDO42' });

  assert.deepEqual(
    a.words.map((w) => w.text),
    b.words.map((w) => w.text)
  );
});

test('Classic mode generates a static non-fading page and wins when all valid words are collected', () => {
  const gs = new GameState(GEN);
  gs.startRound({ classic: true, diff: 'easy', seed: 'CLASSIC1' });

  assert.equal(gs.classic, true);
  assert.equal(Number.isFinite(gs.timeLeftMs), false);
  const validWords = gs.words.filter((w) => w.isValid);
  assert.equal(validWords.length, gs.quota);

  // Words must not move or expire in Classic mode
  const startX = validWords[0].x;
  gs.step(50);
  assert.equal(validWords[0].x, startX);

  for (const w of validWords) {
    gs.interactWithWord(w, 'collect');
  }
  assert.equal(gs.status, 'won');
  assert.equal(gs.getStarRating(), 3);
});

test('Powerup slots activate freeze and purge correctly', () => {
  const gs = new GameState(GEN);
  gs.startRound({ mode: 'campaign', stage: 4, diff: 'normal', seed: 'PWR1' });

  gs.powerups.slots.push('freeze', 'purge');
  assert.equal(gs.usePowerupSlot(0), 'freeze');
  assert.equal(gs.powerups.isFrozen(), true);

  const decoysBefore = gs.words.filter((w) => w.state === 'active' && !w.isValid).length;
  assert.equal(gs.usePowerupSlot(0), 'purge');
  const decoysAfter = gs.words.filter((w) => w.state === 'active' && !w.isValid).length;
  assert.ok(decoysAfter < decoysBefore, 'Decoy Purge should remove decoys');
});

test('Pause and resume halt simulation cleanly', () => {
  const gs = new GameState(GEN);
  gs.startRound({ mode: 'campaign', stage: 1, diff: 'normal', seed: 'PAUSE1' });
  gs.pause();
  const t = gs.timeLeftMs;
  gs.step(50);
  assert.equal(gs.timeLeftMs, t);
  gs.resume();
  gs.step(50);
  assert.ok(gs.timeLeftMs < t);
});
