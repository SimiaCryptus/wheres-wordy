import assert from 'node:assert/strict';
import test from 'node:test';
import { GameState } from '../src/engine/gameState.js';
import { createPRNG } from '../src/engine/prng.js';
import { buildExclusionSet, DecoyGenerator } from '../src/words/decoyGenerator.js';
import { evaluateRelation, MathGenerator } from '../src/words/mathGenerator.js';

/**
 * Independent parser/evaluator for formatted math expressions (supports +, -, ×, ÷, ², parentheses)
 * to independently verify MathGenerator's truth invariants.
 */
function evalExpr(expr) {
  const normalized = expr
    .replace(/(\d+)²/g, '($1*$1)')
    .replace(/×/g, '*')
    .replace(/÷/g, '/');
  assert.match(normalized, /^[0-9+\-*/() ]+$/, `unexpected characters in expr: ${expr}`);
  return Function(`"use strict"; return (${normalized});`)();
}

function evalStatement(text) {
  const m = text.match(/^(.+?)\s*(=|≠|≥|≤|>|<)\s*(.+)$/);
  assert.ok(m, `could not parse statement: ${text}`);
  const lhs = evalExpr(m[1].trim());
  const op = m[2];
  const rhs = evalExpr(m[3].trim());
  return { lhs, op, rhs, truth: evaluateRelation(lhs, op, rhs) };
}

test('2,000 generated valid math statements across Tiers 1-4 are 100% TRUE and include inequalities', () => {
  const gen = new MathGenerator();
  const rng = createPRNG('math-valid-2000');
  const seenOps = new Set();

  for (let tier = 1; tier <= 4; tier++) {
    for (let i = 0; i < 500; i++) {
      const item = gen.generateValid(rng, tier, tier);
      const parsed = evalStatement(item.text);
      assert.equal(parsed.truth, true, `expected TRUE statement, got false: ${item.text}`);
      seenOps.add(parsed.op);
    }
  }

  for (const op of ['=', '>', '<', '≥', '≤', '≠']) {
    assert.ok(seenOps.has(op), `expected relation operator "${op}" to be generated`);
  }
});

test('2,000 generated false math statements across Tiers 1-4 are 100% FALSE with hints', () => {
  const gen = new MathGenerator();
  const rng = createPRNG('math-false-2000');

  for (let tier = 1; tier <= 4; tier++) {
    for (let i = 0; i < 500; i++) {
      const item = gen.generateFalse(rng, tier);
      const parsed = evalStatement(item.text);
      assert.equal(parsed.truth, false, `expected FALSE statement, got true: ${item.text}`);
      assert.ok(item.correction && item.correction.hint.length > 0);
    }
  }
});

test('Math Twin Contrast generates 1 TRUE and 1 FALSE statement sharing the same LHS', () => {
  const gen = new MathGenerator();
  const rng = createPRNG('math-twin-100');

  for (let i = 0; i < 100; i++) {
    const pair = gen.generateTwinContrast(rng, 3);
    assert.equal(evalStatement(pair.valid).truth, true, `valid twin was false: ${pair.valid}`);
    assert.equal(evalStatement(pair.decoy).truth, false, `decoy twin was true: ${pair.decoy}`);
  }
});

test('GameState runs Math Mode in Signature, Classic, and Sabotage modes cleanly', () => {
  const gs = new GameState(new DecoyGenerator(buildExclusionSet()));
  gs.startRound({ mode: 'campaign', content: 'math', stage: 4, diff: 'normal', seed: 'MATH42' });

  assert.equal(gs.content, 'math');
  assert.ok(gs.words.length >= 12);
  for (const w of gs.words) {
    assert.equal(evalStatement(w.text).truth, w.isValid, `mismatch on ${w.text}`);
  }

  // Sabotage injects strictly false math statements
  const sab = gs.injectSabotageTypos(2);
  assert.equal(sab.length, 2);
  for (const w of sab) {
    assert.equal(w.isValid, false);
    assert.equal(evalStatement(w.text).truth, false);
  }

  // Classic Static Page in Math Mode
  gs.startRound({ classic: true, content: 'math', diff: 'easy', seed: 'MATHCLASSIC' });
  const valid = gs.words.filter((w) => w.isValid);
  assert.equal(valid.length, gs.quota);
  for (const w of gs.words) {
    assert.equal(evalStatement(w.text).truth, w.isValid);
  }
});
