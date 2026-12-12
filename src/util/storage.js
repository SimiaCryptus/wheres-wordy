/**
 * Local storage persistence for isolated high scores and device-local preferences.
 */

const PREFS_KEY = 'cognotik:wheres-wordy:prefs';
const SCORES_KEY = 'cognotik:wheres-wordy:scores';

const DEFAULT_PREFS = {
  comfortTilt: true,
  redPenMode: 'auto', // 'auto' | 'on' | 'off'
  reducedMotion: false,
  lastMode: 'campaign',
  lastContent: 'words',
  lastDiff: 'grade-10',
  lastClassic: false,
  customParams: null,
};

export function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return { ...DEFAULT_PREFS };
    return { ...DEFAULT_PREFS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_PREFS };
  }
}

export function savePrefs(partial) {
  try {
    const next = { ...loadPrefs(), ...partial };
    localStorage.setItem(PREFS_KEY, JSON.stringify(next));
    return next;
  } catch {
    return { ...DEFAULT_PREFS, ...partial };
  }
}

export function resetPrefs() {
  try {
    localStorage.removeItem(PREFS_KEY);
  } catch {
    /* ignore */
  }
  return { ...DEFAULT_PREFS };
}

/**
 * Compute isolated high-score bucket key: `(mode, classic, diff)`.
 */
export function scoreBucketKey(mode, classic, diff, content = 'words') {
  const prefix = content === 'math' ? 'math:' : '';
  return `${prefix}${classic ? 'classic' : mode}:${diff}`;
}

export function getBestScore(mode, classic, diff, content = 'words') {
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    if (!raw) return 0;
    const data = JSON.parse(raw);
    return Number(data[scoreBucketKey(mode, classic, diff, content)]) || 0;
  } catch {
    return 0;
  }
}

export function recordScore(mode, classic, diff, score, content = 'words') {
  const key = scoreBucketKey(mode, classic, diff, content);
  try {
    const raw = localStorage.getItem(SCORES_KEY);
    const data = raw ? JSON.parse(raw) : {};
    const prev = Number(data[key]) || 0;
    const isNewBest = score > prev;
    if (isNewBest) {
      data[key] = score;
      localStorage.setItem(SCORES_KEY, JSON.stringify(data));
    }
    return { best: Math.max(prev, score), isNewBest };
  } catch {
    return { best: score, isNewBest: false };
  }
}
