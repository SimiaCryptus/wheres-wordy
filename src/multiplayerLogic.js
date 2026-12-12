/**
 * Pure, headless multiplayer room state & standings logic for Where's Wordo.
 * Supports 3 modes:
 *   - `crowd_race`: Seeded Crowd Race (2-8P parallel score race)
 *   - `communal_hunt`: Communal Classic Hunt (2-8P atomic first-writer-wins claims)
 *   - `typo_sabotage`: Typo Sabotage Duel (2-4P race with targeted misspelling attacks)
 */

export const MP_MODES = [
  {
    id: 'crowd_race',
    label: 'Seeded Crowd Race (2–8P)',
    minPlayers: 2,
    maxPlayers: 8,
    turnMode: false,
  },
  {
    id: 'communal_hunt',
    label: 'Communal Classic Hunt (2–8P)',
    minPlayers: 2,
    maxPlayers: 8,
    turnMode: false,
  },
  {
    id: 'typo_sabotage',
    label: 'Typo Sabotage Duel (2–4P)',
    minPlayers: 2,
    maxPlayers: 4,
    turnMode: false,
  },
];

export class MultiplayerRoomModel {
  constructor() {
    this.reset();
  }

  reset() {
    this.active = false;
    this.roomId = null;
    this.mode = 'crowd_race';
    this.myUid = null;
    this.hostUid = null;
    this.roundId = 1;
    this.seed = '';
    this.settings = {};
    /** @type {Array<{ uid: string, name: string, online?: boolean, isHost?: boolean }>} */
    this.players = [];
    /** @type {Map<string, { uid: string, score: number, found: number, streak: number, finished: boolean, lastWord: string }>} */
    this.scores = new Map();
    /** @type {Map<string, string>} wordText -> winnerUid (for communal_hunt deduplication) */
    this.claimedWords = new Map();
  }

  configureRoom({ roomId, mode, settings = {}, seed = '', myUid = null, players = [] }) {
    this.active = true;
    this.roomId = roomId || null;
    this.mode = MP_MODES.some((m) => m.id === mode) ? mode : 'crowd_race';
    this.settings = { ...settings };
    this.seed = String(seed || 'WORDO-MP');
    this.myUid = myUid;
    this.roundId = 1;
    this.claimedWords.clear();
    this.scores.clear();
    this.setPlayers(players);
  }

  startNewRound(roundId, seed) {
    this.roundId = roundId;
    this.seed = String(seed || `WORDO-R${roundId}`);
    this.claimedWords.clear();
    for (const entry of this.scores.values()) {
      entry.score = 0;
      entry.found = 0;
      entry.streak = 0;
      entry.finished = false;
      entry.lastWord = '';
    }
  }

  setPlayers(list = []) {
    this.players = list.map((p) => ({
      uid: p.uid,
      name: p.name || 'Player',
      online: p.online !== false,
      isHost: Boolean(p.isHost),
    }));
    const host = this.players.find((p) => p.isHost) || this.players[0];
    this.hostUid = host ? host.uid : this.hostUid;
    for (const p of this.players) {
      this._ensureScore(p.uid);
    }
  }

  isHost() {
    return Boolean(this.myUid && this.hostUid && this.myUid === this.hostUid);
  }

  getPlayerName(uid) {
    const found = this.players.find((p) => p.uid === uid);
    return found ? found.name : 'Player';
  }

  _ensureScore(uid) {
    if (!this.scores.has(uid)) {
      this.scores.set(uid, {
        uid,
        score: 0,
        found: 0,
        streak: 0,
        finished: false,
        lastWord: '',
      });
    }
    return this.scores.get(uid);
  }

  /**
   * Update a player's score snapshot in Race / Sabotage modes.
   */
  applyScoreUpdate(uid, { score = 0, found = 0, streak = 0, finished = false, lastWord = '' }) {
    if (!uid) return;
    const entry = this._ensureScore(uid);
    entry.score = Number(score) || 0;
    entry.found = Number(found) || 0;
    entry.streak = Number(streak) || 0;
    entry.finished = Boolean(finished);
    if (lastWord) entry.lastWord = String(lastWord);
  }

  /**
   * Apply an atomic word claim in Communal Classic Hunt mode.
   * Returns true if newly claimed, false if already claimed.
   */
  applyWordClaim(uid, wordText, points = 150) {
    const key = String(wordText || '').toUpperCase();
    if (!uid || !key) return false;
    if (this.claimedWords.has(key)) return false;

    this.claimedWords.set(key, uid);
    const entry = this._ensureScore(uid);
    entry.score += Number(points) || 0;
    entry.found += 1;
    entry.lastWord = key;
    return true;
  }

  /**
   * Choose the best target opponent UID for Typo Sabotage (current leader who
   * isn't the sender, falling back to any online opponent).
   */
  pickSabotageTarget(senderUid) {
    const standings = this.getStandings();
    const candidate = standings.find((row) => row.uid !== senderUid && row.online);
    if (candidate) return candidate.uid;
    const anyOther = standings.find((row) => row.uid !== senderUid);
    return anyOther ? anyOther.uid : null;
  }

  /**
   * Return sorted standings (highest score first, then found count, then name).
   */
  getStandings() {
    const rows = [];
    const seen = new Set();
    for (const p of this.players) {
      seen.add(p.uid);
      const s = this._ensureScore(p.uid);
      rows.push({
        uid: p.uid,
        name: p.name,
        online: p.online,
        isMe: p.uid === this.myUid,
        isHost: p.uid === this.hostUid,
        score: s.score,
        found: s.found,
        streak: s.streak,
        finished: s.finished,
        lastWord: s.lastWord,
      });
    }
    for (const [uid, s] of this.scores) {
      if (seen.has(uid)) continue;
      rows.push({
        uid,
        name: this.getPlayerName(uid),
        online: false,
        isMe: uid === this.myUid,
        isHost: uid === this.hostUid,
        score: s.score,
        found: s.found,
        streak: s.streak,
        finished: s.finished,
        lastWord: s.lastWord,
      });
    }

    rows.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      if (b.found !== a.found) return b.found - a.found;
      return a.name.localeCompare(b.name);
    });
    return rows;
  }

  /**
   * Build deterministic game start options for the active room mode & round.
   */
  getRoundLaunchConfig() {
    const isCommunal = this.mode === 'communal_hunt';
    const cfg = {
      mode: 'campaign',
      content: this.settings.content === 'math' ? 'math' : 'words',
      classic: isCommunal,
      stage: isCommunal ? 1 : Number(this.settings.stage) || 4,
      diff: this.settings.diff || 'grade-10',
      seed: `${this.seed}-R${this.roundId}`,
    };
    if (this.settings.customParams) {
      cfg.customParams = this.settings.customParams;
    }
    return cfg;
  }
}
