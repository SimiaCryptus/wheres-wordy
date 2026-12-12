import { MP_MODES, MultiplayerRoomModel } from './multiplayerLogic.js';

/**
 * Standalone-safe Cognotik Multiplayer adapter for Where's Wordo.
 * Registers with `window.CognotikMultiplayer` (`/js/multiplayer.js`) when present,
 * and makes zero network requests in single-player or standalone deployments.
 */

const SCORE_THROTTLE_MS = 450;

function esc(str) {
  return String(str ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]
  );
}

export function createMultiplayerAdapter({
  getSettings,
  onStartRound,
  onRemoteClaim,
  onSabotage,
  onBanner,
}) {
  const model = new MultiplayerRoomModel();
  let lastScoreSentAt = 0;
  let scoreTimer = null;
  let pendingScore = null;

  const panelEl = document.getElementById('mp-panel');
  const titleEl = document.getElementById('mp-mode-title');
  const listEl = document.getElementById('mp-roster');
  const btnRematch = document.getElementById('btn-mp-rematch');
  const btnLeave = document.getElementById('btn-mp-leave');

  function mpSdk() {
    return typeof window !== 'undefined' ? window.CognotikMultiplayer || null : null;
  }

  function renderPanel() {
    if (!panelEl || !listEl) return;
    panelEl.hidden = !model.active;
    if (!model.active) return;

    const modeDef = MP_MODES.find((m) => m.id === model.mode);
    if (titleEl) {
      titleEl.textContent = `${modeDef ? modeDef.label.split(' (')[0] : 'Multiplayer'} · R${model.roundId}`;
    }

    const standings = model.getStandings();
    listEl.innerHTML = standings
      .map(
        (row, idx) => `
      <li class="mp-row${row.isMe ? ' is-me' : ''}${row.finished ? ' is-done' : ''}">
        <span class="mp-rank">${idx + 1}.</span>
        <span class="mp-dot ${row.online ? 'on' : 'off'}" aria-hidden="true"></span>
        <span class="mp-name">${esc(row.name)}${row.isMe ? ' (You)' : ''}</span>
        <span class="mp-score">${row.score.toLocaleString()}</span>
      </li>`
      )
      .join('');

    if (btnRematch) {
      btnRematch.hidden = !model.isHost();
    }
  }

  function flushScore() {
    if (!model.active || !pendingScore) return;
    const sdk = mpSdk();
    if (!sdk) return;
    lastScoreSentAt = performance.now();
    const payload = pendingScore;
    pendingScore = null;
    sdk.send('score:update', payload);
  }

  function sendScoreUpdate(payload, immediate = false) {
    if (!model.active) return;
    model.applyScoreUpdate(model.myUid, payload);
    renderPanel();

    if (model.mode === 'communal_hunt') return; // Communal uses atomic word:claim events

    pendingScore = { ...payload, roundId: model.roundId };
    const elapsed = performance.now() - lastScoreSentAt;
    if (immediate || elapsed >= SCORE_THROTTLE_MS) {
      clearTimeout(scoreTimer);
      scoreTimer = null;
      flushScore();
    } else if (!scoreTimer) {
      scoreTimer = setTimeout(() => {
        scoreTimer = null;
        flushScore();
      }, SCORE_THROTTLE_MS - elapsed);
    }
  }

  function sendWordClaim(wordText, points, isWordo) {
    if (!model.active || model.mode !== 'communal_hunt') return;
    const sdk = mpSdk();
    if (!sdk) return;
    const upper = String(wordText).toUpperCase();
    sdk.send(
      'word:claim',
      { roundId: model.roundId, word: upper, points, isWordo: Boolean(isWordo) },
      { claimKey: `r${model.roundId}:word:${upper}` }
    );
  }

  function sendSabotage(count = 2, reason = 'Synergy') {
    if (!model.active || model.mode !== 'typo_sabotage') return;
    const sdk = mpSdk();
    if (!sdk) return;
    const targetId = model.pickSabotageTarget(model.myUid);
    if (!targetId) return;
    sdk.send(
      'attack:typos',
      { roundId: model.roundId, count, reason, fromName: model.getPlayerName(model.myUid) },
      { targetId }
    );
  }

  function requestRematch() {
    if (!model.active || !model.isHost()) return;
    const sdk = mpSdk();
    if (!sdk) return;
    const nextRound = model.roundId + 1;
    const nextSeed = `${Math.floor(Math.random() * 1e8)
      .toString(36)
      .toUpperCase()}`;
    sdk.send(
      'round:start',
      { roundId: nextRound, seed: nextSeed },
      { claimKey: `round:${nextRound}` }
    );
  }

  if (btnRematch) {
    btnRematch.addEventListener('click', () => requestRematch());
  }
  if (btnLeave) {
    btnLeave.addEventListener('click', () => {
      mpSdk()?.leaveRoom?.();
    });
  }

  // Register with shared Cognotik Multiplayer SDK if loaded
  const sdk = mpSdk();
  if (sdk && typeof sdk.registerGame === 'function') {
    sdk.registerGame({
      gameId: 'wheres-wordy',
      modes: MP_MODES,
      getSettings: () => getSettings(),
      applyRoomConfig: ({ roomId, mode, settings, seed, myUid, players }) => {
        model.configureRoom({ roomId, mode, settings, seed, myUid, players });
        renderPanel();
        onStartRound(model.getRoundLaunchConfig(), { roomId, mode: model.mode });
      },
      onPresence: ({ players }) => {
        model.setPlayers(players || []);
        renderPanel();
      },
      onEvent: (ev) => {
        if (!model.active || !ev) return;
        const { senderId, type, payload = {}, replayed } = ev;

        if (type === 'round:start') {
          if (payload.roundId && payload.roundId > model.roundId) {
            model.startNewRound(payload.roundId, payload.seed);
            renderPanel();
            onStartRound(model.getRoundLaunchConfig(), {
              roomId: model.roomId,
              mode: model.mode,
              rematch: true,
            });
          }
          return;
        }

        if (payload.roundId && payload.roundId !== model.roundId) return;

        if (type === 'score:update') {
          model.applyScoreUpdate(senderId, payload);
          renderPanel();
        } else if (type === 'word:claim') {
          const accepted = model.applyWordClaim(senderId, payload.word, payload.points);
          if (accepted) {
            renderPanel();
            if (senderId !== model.myUid) {
              onRemoteClaim?.({
                word: payload.word,
                playerName: model.getPlayerName(senderId),
                points: payload.points,
                replayed: Boolean(replayed),
              });
            }
          }
        } else if (type === 'attack:typos' && !replayed && senderId !== model.myUid) {
          const count = Math.max(1, Math.min(4, Number(payload.count) || 2));
          onSabotage?.({
            count,
            fromName: payload.fromName || model.getPlayerName(senderId),
            reason: payload.reason || 'Synergy',
          });
        }
      },
      onReplayEnd: () => {
        renderPanel();
      },
      onRoomClosed: ({ reason }) => {
        onBanner?.(`Online room closed${reason ? `: ${reason}` : '.'}`);
        model.reset();
        renderPanel();
      },
      onLeave: () => {
        clearTimeout(scoreTimer);
        scoreTimer = null;
        pendingScore = null;
        model.reset();
        renderPanel();
      },
    });
  }

  return {
    isActive: () => model.active,
    getMode: () => model.mode,
    getModel: () => model,
    sendScoreUpdate,
    sendWordClaim,
    sendSabotage,
    requestRematch,
  };
}
