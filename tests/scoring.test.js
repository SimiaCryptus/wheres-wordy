import assert from 'node:assert/strict';
import test from 'node:test';
import { ScoringEngine } from '../src/engine/scoring.js';
import { createWordEntity } from '../src/engine/wordEntity.js';

test('valid collection awards speed bonus and streak multiplier', () => {
  const sc = new ScoringEngine({ falsePenalty: 125 });
  const w = createWordEntity({ text: 'BRIDGE', isValid: true, lifetimeMs: 5000 });
  w.ageMs = 400; // Fresh catch (<28%)

  const res = sc.recordValidCollect(w, 1000);
  assert.equal(res.speedLabel, 'Fresh Catch!');
  assert.ok(res.delta > 200);
  assert.equal(sc.validFound, 1);
  assert.equal(sc.streak, 1);
});

test('false positive deducts negative points and resets streak unless shielded', () => {
  const sc = new ScoringEngine({ falsePenalty: 150 });
  const valid = createWordEntity({ text: 'APPLE', isValid: true });
  sc.recordValidCollect(valid, 1000);
  const beforeScore = sc.score;

  const decoy = createWordEntity({
    text: 'SEPERATE',
    isValid: false,
    correction: { word: 'SEPARATE', hint: 'a-r-a' },
  });

  // Shielded mistake preserves streak and loses 0 points
  const shielded = sc.recordMistake(decoy, 'false_positive', { shieldActive: true });
  assert.equal(shielded.delta, 0);
  assert.equal(shielded.shielded, true);
  assert.equal(sc.streak, 1);
  assert.equal(sc.score, beforeScore);

  // Unshielded mistake deducts penalty and logs correction
  const unshielded = sc.recordMistake(decoy, 'false_positive', { shieldActive: false });
  assert.equal(unshielded.delta, -150);
  assert.equal(sc.streak, 0);
  assert.equal(sc.score, Math.max(0, beforeScore - 150));
  assert.equal(sc.mistakeLog.length, 1);
  assert.equal(sc.mistakeLog[0].correction, 'SEPARATE');
});

test('concurrent True + False match within 2s triggers Sharp Eye Sync bonus', () => {
  const sc = new ScoringEngine();
  const valid = createWordEntity({ text: 'CASTLE', isValid: true });
  const decoy = createWordEntity({ text: 'BLORFT', isValid: false });

  sc.recordValidCollect(valid, 1000);
  const strikeRes = sc.recordDecoyStrike(decoy, 2200); // 1.2s later
  assert.equal(sc.synergyCount, 1);
  assert.ok(strikeRes.bonuses.some((b) => b.type === 'synergy'));
});

test('Twin Contrast pair triggers +300 bonus and instant powerup', () => {
  const sc = new ScoringEngine();
  const valid = createWordEntity({ text: 'DEFINITELY', isValid: true, twinId: 'twin-1' });
  const decoy = createWordEntity({ text: 'DEFINATELY', isValid: false, twinId: 'twin-1' });

  sc.recordDecoyStrike(decoy, 1000);
  const res = sc.recordValidCollect(valid, 2500);
  assert.equal(sc.twinContrastCount, 1);
  assert.equal(res.powerupEarned, true);
  assert.ok(res.bonuses.some((b) => b.type === 'twin'));
});
