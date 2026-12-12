import assert from 'node:assert/strict';
import test from 'node:test';
import { hitTestWord, stepPhysics, testObbCollision } from '../src/engine/physics.js';
import { createWordEntity } from '../src/engine/wordEntity.js';

test('testObbCollision detects overlapping and separated rotated OBBs', () => {
  const a = createWordEntity({ text: 'BRIDGE', x: 200, y: 200, angle: 0.2 });
  const b = createWordEntity({ text: 'CASTLE', x: 230, y: 205, angle: -0.2 });
  const c = createWordEntity({ text: 'PLANET', x: 500, y: 500, angle: 0 });

  const hitAB = testObbCollision(a, b);
  assert.equal(hitAB.collided, true);
  assert.ok(hitAB.depth > 0);

  const hitAC = testObbCollision(a, c);
  assert.equal(hitAC.collided, false);
});

test('stepPhysics separates colliding words and bounces off arena walls', () => {
  const bounds = { left: 10, top: 10, right: 600, bottom: 400 };
  const a = createWordEntity({ text: 'APPLE', x: 200, y: 200, vx: 60, vy: 0 });
  const b = createWordEntity({
    text: 'MANGO',
    x: 200 + a.halfW + a.halfW - 4,
    y: 200,
    vx: -60,
    vy: 0,
  });

  const contacts = stepPhysics([a, b], 0.016, bounds, { collisions: true });
  assert.equal(contacts.length, 1);
  assert.ok(a.vx < 0, 'word A should bounce left');
  assert.ok(b.vx > 0, 'word B should bounce right');

  // Wall bounce test
  const wallWord = createWordEntity({ text: 'WALL', x: 15, y: 200, vx: -90, vy: 0 });
  stepPhysics([wallWord], 0.03, bounds, { collisions: false });
  assert.ok(wallWord.vx > 0, 'word hitting left wall should reverse vx');
  assert.ok(wallWord.x >= bounds.left + wallWord.halfW);
});

test('stepPhysics clamps angle when comfortTilt is enabled', () => {
  const bounds = { left: 0, top: 0, right: 800, bottom: 600 };
  const w = createWordEntity({ text: 'SPIN', x: 300, y: 300, angle: 0.48, omega: 1.0 });
  for (let i = 0; i < 10; i++) {
    stepPhysics([w], 0.05, bounds, { comfortTilt: true });
  }
  const maxRad = (28 * Math.PI) / 180 + 0.001;
  assert.ok(Math.abs(w.angle) <= maxRad, `angle ${w.angle} exceeded comfort tilt`);
});

test('hitTestWord respects rotation and touch padding', () => {
  const w = createWordEntity({ text: 'GUITAR', x: 300, y: 300, angle: Math.PI / 4 });
  assert.equal(hitTestWord(w, 300, 300, false), true);
  assert.equal(hitTestWord(w, 100, 100, false), false);
  // Touch mode has at least 44px effective vertical hit target
  assert.equal(hitTestWord(w, 300, 318, true), true);
});
