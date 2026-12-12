import assert from 'node:assert/strict';
import test from 'node:test';
import { GameState } from '../src/engine/gameState.js';
import { MP_MODES, MultiplayerRoomModel } from '../src/multiplayerLogic.js';
import { buildExclusionSet, DecoyGenerator } from '../src/words/decoyGenerator.js';

const GEN = new DecoyGenerator(buildExclusionSet());

test('MultiplayerRoomModel configures room, tracks standings, and resets cleanly on new round', () => {
  const m = new MultiplayerRoomModel();
  assert.equal(MP_MODES.length, 3);

  m.configureRoom({
    roomId: 'TAG12345-ABCD1234',
    mode: 'crowd_race',
    settings: { stage: 4, diff: 'hard' },
    seed: 'SEED99',
    myUid: 'u_alice',
    players: [
      { uid: 'u_alice', name: 'Alice', isHost: true, online: true },
      { uid: 'u_bob', name: 'Bob', isHost: false, online: true },
    ],
  });

  assert.equal(m.isHost(), true);
  assert.deepEqual(m.getRoundLaunchConfig(), {
    mode: 'campaign',
    content: 'words',
    classic: false,
    stage: 4,
    diff: 'hard',
    seed: 'SEED99-R1',
  });

  m.applyScoreUpdate('u_alice', { score: 420, found: 3, streak: 3 });
  m.applyScoreUpdate('u_bob', { score: 680, found: 4, streak: 2 });

  const standings = m.getStandings();
  assert.equal(standings[0].uid, 'u_bob');
  assert.equal(standings[1].uid, 'u_alice');

  m.startNewRound(2, 'NEXTSEED');
  assert.equal(m.roundId, 2);
  assert.equal(m.getStandings()[0].score, 0);
});

test('Communal Classic Hunt deduplicates atomic word claims and removes words from GameState', () => {
  const m = new MultiplayerRoomModel();
  m.configureRoom({
    roomId: 'ROOM-HUNT',
    mode: 'communal_hunt',
    settings: { diff: 'easy' },
    seed: 'HUNT1',
    myUid: 'u_alice',
    players: [
      { uid: 'u_alice', name: 'Alice', isHost: true },
      { uid: 'u_bob', name: 'Bob', isHost: false },
    ],
  });

  assert.equal(m.getRoundLaunchConfig().classic, true);
  assert.equal(m.applyWordClaim('u_bob', 'PELICAN', 210), true);
  // Duplicate claim for same word must be rejected
  assert.equal(m.applyWordClaim('u_alice', 'PELICAN', 210), false);
  assert.equal(m.getStandings()[0].uid, 'u_bob');

  const gs = new GameState(GEN);
  gs.startRound(m.getRoundLaunchConfig());
  const firstValid = gs.words.find((w) => w.isValid && w.state === 'active');
  assert.ok(firstValid);

  const removed = gs.applyRemoteClaim(firstValid.text);
  assert.equal(removed.text, firstValid.text);
  assert.equal(firstValid.state, 'collected');
});

test('Typo Sabotage picks leading opponent and injects curated misspellings', () => {
  const m = new MultiplayerRoomModel();
  m.configureRoom({
    roomId: 'ROOM-SAB',
    mode: 'typo_sabotage',
    settings: { stage: 4, diff: 'normal' },
    seed: 'SAB1',
    myUid: 'u_alice',
    players: [
      { uid: 'u_alice', name: 'Alice', isHost: true, online: true },
      { uid: 'u_bob', name: 'Bob', online: true },
      { uid: 'u_cara', name: 'Cara', online: true },
    ],
  });

  m.applyScoreUpdate('u_bob', { score: 300, found: 2 });
  m.applyScoreUpdate('u_cara', { score: 750, found: 5 });
  assert.equal(m.pickSabotageTarget('u_alice'), 'u_cara');

  const gs = new GameState(GEN);
  gs.startRound(m.getRoundLaunchConfig());
  const before = gs.words.length;
  const injected = gs.injectSabotageTypos(2);
  assert.equal(injected.length, 2);
  assert.equal(gs.words.length, before + 2);
  assert.ok(injected.every((w) => !w.isValid && w.decoyType === 'misspelling'));
});
