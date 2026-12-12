import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { createPRNG } from '../src/engine/prng.js';
import { buildExclusionSet, DecoyGenerator, levenshtein } from '../src/words/decoyGenerator.js';

const DIR = path.dirname(fileURLToPath(import.meta.url));
const DICT_PATH = path.resolve(DIR, '../src/words/exclusionDict.txt');
const RAW_DICT = fs.readFileSync(DICT_PATH, 'utf8');
const EXCLUSION = buildExclusionSet(RAW_DICT);
const GEN = new DecoyGenerator(EXCLUSION);

test('exclusionSet loads dictionary and includes UK spelling safety guards', () => {
  assert.ok(EXCLUSION.size > 40000, `expected >40k words, got ${EXCLUSION.size}`);
  assert.equal(EXCLUSION.has('COLOUR'), true);
  assert.equal(EXCLUSION.has('FAVOUR'), true);
  assert.equal(EXCLUSION.has('THEATRE'), true);
  assert.equal(EXCLUSION.has('SEPARATE'), true);
});

test('5,000 generated decoys across all 4 engines have 0% collision with exclusionDict', () => {
  const rng = createPRNG('stress-5000');
  let collisions = 0;

  for (let i = 0; i < 1250; i++) {
    const g = GEN.generateGobbledygook(rng);
    const p = GEN.generatePseudoWord(rng);
    const m = GEN.generateCuratedMisspelling(rng);
    const n = GEN.generateNearMiss(rng);

    for (const item of [g, p, m, n]) {
      if (EXCLUSION.has(item.text)) collisions++;
      assert.ok(item.text.length >= 4, `decoy too short: ${item.text}`);
    }
  }

  assert.equal(collisions, 0, `found ${collisions} real words generated as decoys`);
});

test('pickTwinContrast returns a valid word paired with a safe misspelling', () => {
  const rng = createPRNG('twin-test');
  for (let i = 0; i < 50; i++) {
    const pair = GEN.pickTwinContrast(rng);
    assert.ok(EXCLUSION.has(pair.valid), `expected valid word ${pair.valid} in dict`);
    assert.equal(EXCLUSION.has(pair.decoy), false, `decoy ${pair.decoy} must not be in dict`);
    assert.notEqual(pair.valid, pair.decoy);
    assert.ok(pair.hint.length > 0);
  }
});

test('levenshtein distance computes accurate edit distances', () => {
  assert.equal(levenshtein('SEPARATE', 'SEPERATE'), 1);
  assert.equal(levenshtein('APPLE', 'APPLE'), 0);
  assert.equal(levenshtein('CAT', 'DOG'), 3);
});
