import { themes as THEME_MANIFEST } from '../themes.js';
import { AudioManager } from './audio/audioManager.js';
import { createThemeSync } from './color/themeSync.js';
import {
  DEFAULT_CUSTOM_PARAMS,
  formatCustomSummary,
  getDifficulty,
  normalizeGameDifficulty,
  sanitizeCustomParams,
} from './config/difficulties.js';
import { getStage, STAGES } from './config/stages.js';
import { getDifficultyConfig } from './difficultyConfig.js';
import { createDifficultySync, DEFAULT_DIFFICULTY } from './difficultySync.js';
import { GameState } from './engine/gameState.js';
import { POWERUP_DEFS } from './engine/powerups.js';
import { createMultiplayerAdapter } from './multiplayer.js';
import { BackdropRenderer } from './render/backdropRenderer.js';
import { CrowdRenderer } from './render/crowdRenderer.js';
import { ParticleSystem } from './render/particles.js';
import { InputController } from './ui/inputController.js';
import { getBestScore, loadPrefs, recordScore, resetPrefs, savePrefs } from './util/storage.js';
import { createUrlSettings } from './util/urlSettings.js';
import { buildExclusionSet, DecoyGenerator } from './words/decoyGenerator.js';

const THEME_LABELS = {
  mainMenu: 'Main Menu',
  newGame: 'New Game',
  hardcoreMode: 'Hardcore',
  synthwave: 'Synthwave',
  hydroZone: 'Hydro Zone',
  jungleBiome: 'Jungle',
  questLog: 'Quest Log',
  powerUp: 'Power Up',
  storybook: 'Storybook',
};

const MODES = new Set(['campaign', 'endless', 'daily']);
const CONTENTS = new Set(['words', 'math']);
const TIER_NAMES = { 1: 'Simple', 2: 'Standard', 3: 'Tricky', 4: 'Master' };

const urlSettings = createUrlSettings({
  schema: {
    mode: {
      default: 'campaign',
      parse: (v) => (MODES.has(v) ? v : 'campaign'),
    },
    content: {
      default: 'words',
      parse: (v) => (CONTENTS.has(v) ? v : 'words'),
    },
    classic: {
      default: false,
      parse: (v) => v === '1' || v === 'true',
      serialize: (v) => (v ? '1' : null),
    },
    difficulty: {
      default: DEFAULT_DIFFICULTY,
      parse: (v) => normalizeGameDifficulty(v),
    },
    stage: {
      default: 1,
      parse: (v) => Math.max(1, Math.min(STAGES.length, Number.parseInt(v, 10) || 1)),
      serialize: (v) => String(v),
    },
    seed: {
      default: '',
      parse: (v) =>
        String(v || '')
          .replace(/[^a-zA-Z0-9_-]/g, '')
          .slice(0, 32),
      serialize: (v) => (v ? String(v) : null),
    },
    autostart: {
      default: false,
      parse: (v) => v === '1' || v === 'true',
      serialize: (v) => (v ? '1' : null),
    },
    cPop: {
      default: DEFAULT_CUSTOM_PARAMS.populationScale,
      parse: (v) => Number.parseFloat(v),
      serialize: (v) => String(v),
    },
    cQuota: {
      default: DEFAULT_CUSTOM_PARAMS.quota,
      parse: (v) => Number.parseInt(v, 10),
      serialize: (v) => String(v),
    },
    cLife: {
      default: DEFAULT_CUSTOM_PARAMS.lifetimeMs,
      parse: (v) => Number.parseInt(v, 10),
      serialize: (v) => String(v),
    },
    cDur: {
      default: DEFAULT_CUSTOM_PARAMS.durationSec,
      parse: (v) => Number.parseInt(v, 10),
      serialize: (v) => String(v),
    },
    cSpd: {
      default: DEFAULT_CUSTOM_PARAMS.speedMult,
      parse: (v) => Number.parseFloat(v),
      serialize: (v) => String(v),
    },
    cTf: {
      default: DEFAULT_CUSTOM_PARAMS.validRatio,
      parse: (v) => Number.parseFloat(v),
      serialize: (v) => String(v),
    },
    cTier: {
      default: DEFAULT_CUSTOM_PARAMS.complexity,
      parse: (v) => Number.parseInt(v, 10),
      serialize: (v) => String(v),
    },
    cPen: {
      default: DEFAULT_CUSTOM_PARAMS.falsePenalty,
      parse: (v) => Number.parseInt(v, 10),
      serialize: (v) => String(v),
    },
    cCol: {
      default: DEFAULT_CUSTOM_PARAMS.collisions,
      parse: (v) => v !== '0' && v !== 'false',
      serialize: (v) => (v ? '1' : '0'),
    },
  },
});

function readCssPalette() {
  const cs = getComputedStyle(document.documentElement);
  const get = (prop, fallback) => cs.getPropertyValue(prop).trim() || fallback;
  return {
    canvas: get('--color-canvas', '#1d2238'),
    surface1: get('--color-surface-1', '#272d49'),
    surface2: get('--color-surface-2', '#31395b'),
    text: get('--color-text', '#f1f4ff'),
    textMuted: get('--color-text-muted', '#b8c0dd'),
    border: get('--color-border', '#6b7bc8'),
    brand: get('--color-brand', '#7c96ff'),
    accent: get('--color-accent', '#f4c65c'),
    warning: get('--color-warning', '#f2b84b'),
    danger: get('--color-danger', '#f0645a'),
    success: get('--color-success', '#4cd68c'),
  };
}

function formatTime(ms) {
  if (!Number.isFinite(ms)) return '∞';
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

async function loadDictionaryText() {
  try {
    const resp = await fetch('./src/words/exclusionDict.txt');
    if (resp.ok) return await resp.text();
  } catch {
    /* fallback to built-in valid pools + UK exclusions */
  }
  return '';
}

async function boot() {
  const canvas = document.getElementById('game-canvas');
  const ctx = canvas.getContext('2d');
  const wrap = document.getElementById('playfield-wrap');

  const els = {
    score: document.getElementById('hud-score'),
    progressLabel: document.getElementById('hud-progress-label'),
    progress: document.getElementById('hud-progress'),
    timerPill: document.getElementById('hud-timer-pill'),
    timer: document.getElementById('hud-timer'),
    streak: document.getElementById('hud-streak'),
    modeBadge: document.getElementById('hud-mode-badge'),
    stageBanner: document.getElementById('stage-banner'),
    srAnnounce: document.getElementById('sr-announce'),
    powerFill: document.getElementById('power-gauge-fill'),
    powerSlots: [...document.querySelectorAll('.power-slot')],
    activeBuffs: document.getElementById('active-buffs'),
    bottomBar: document.getElementById('bottom-bar'),
    btnRedPen: document.getElementById('btn-red-pen'),
    redPenLabel: document.getElementById('red-pen-label'),
    btnPause: document.getElementById('btn-pause'),
    btnRestart: document.getElementById('btn-restart'),
    btnSettings: document.getElementById('btn-settings'),
    btnMute: document.getElementById('btn-mute'),
    btnHelp: document.getElementById('btn-help'),
    modalWelcome: document.getElementById('modal-welcome'),
    modalPause: document.getElementById('modal-pause'),
    modalSettings: document.getElementById('modal-settings'),
    modalHelp: document.getElementById('modal-help'),
    modalEnd: document.getElementById('modal-end'),
    synthDrawer: document.getElementById('synth-drawer'),
    tartletPlayer: document.getElementById('tartlet-player'),
  };

  let palette = readCssPalette();
  const backdrop = new BackdropRenderer();
  const particles = new ParticleSystem();
  const renderer = new CrowdRenderer(backdrop, particles);

  let prefs = loadPrefs();
  const reducedMotionMedia = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const isReducedMotion = () => Boolean(prefs.reducedMotion || reducedMotionMedia?.matches);
  particles.reducedMotion = isReducedMotion();

  // Theme sync
  let currentThemeId = document.documentElement.getAttribute('data-theme') || 'mainMenu';
  const themeSync = createThemeSync({
    gameId: 'wheres-wordy',
    themes: THEME_MANIFEST,
    onApply: (themeId) => {
      currentThemeId = themeId;
      palette = readCssPalette();
      backdrop.cacheCanvas = null;
      renderThemeSwatches(themeId);
    },
  });

  // Audio manager
  const audio = new AudioManager(els.tartletPlayer, {
    onPrefsChange: (ap) => {
      els.btnMute.textContent = ap.muted ? '🔇' : '🔊';
      document.getElementById('set-mute').checked = ap.muted;
      document.getElementById('set-music').checked = !ap.musicMuted;
      document.getElementById('set-sfx').checked = !ap.sfxMuted;
      document.getElementById('set-volume').value = String(ap.volume ?? 1);
    },
  });

  // Word engine
  const dictText = await loadDictionaryText();
  const exclusionSet = buildExclusionSet(dictText);
  const decoyGen = new DecoyGenerator(exclusionSet);

  // Initial config from URL (falling back to prefs + site-wide difficulty sync)
  const rawSearchParams = new URLSearchParams(window.location.search);
  const rawUrlDiff = rawSearchParams.get('difficulty') || rawSearchParams.get('diff');
  const urlRequestedCustom =
    typeof rawUrlDiff === 'string' && rawUrlDiff.trim().toLowerCase() === 'custom';
  const urlCfg = urlSettings.read();
  const hasUrlParams = urlSettings.hasAny() || Boolean(rawUrlDiff);
  const initialCustom = sanitizeCustomParams(
    urlRequestedCustom
      ? {
          populationScale: urlCfg.cPop,
          quota: urlCfg.cQuota,
          lifetimeMs: urlCfg.cLife,
          durationSec: urlCfg.cDur,
          speedMult: urlCfg.cSpd,
          validRatio: urlCfg.cTf,
          complexity: urlCfg.cTier,
          falsePenalty: urlCfg.cPen,
          collisions: urlCfg.cCol,
        }
      : prefs.customParams || DEFAULT_CUSTOM_PARAMS
  );

  const activeConfig = {
    mode: hasUrlParams ? urlCfg.mode : prefs.lastMode || 'campaign',
    content: hasUrlParams ? urlCfg.content : prefs.lastContent || 'words',
    classic: hasUrlParams ? urlCfg.classic : Boolean(prefs.lastClassic),
    diff: urlRequestedCustom ? 'custom' : DEFAULT_DIFFICULTY,
    customParams: initialCustom,
    stage: urlCfg.stage || 1,
    seed: urlCfg.seed || '',
  };

  let bannerTimer = null;
  function showStageBanner(text, ms = 2200) {
    els.stageBanner.textContent = text;
    els.stageBanner.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      els.stageBanner.hidden = true;
    }, ms);
  }

  function announce(text) {
    els.srAnnounce.textContent = text;
  }

  let canvasWidth = 800;
  let canvasHeight = 600;

  const state = new GameState(decoyGen, (evt) => handleGameEvent(evt));
  state.comfortTilt = prefs.comfortTilt;

  function handleGameEvent(evt) {
    if (evt.type === 'validCollected') {
      const { word, result } = evt;
      audio.sfx.playValidCatch(result.streak, word.isWordo);
      particles.spawnStampBurst(
        word.x,
        word.y,
        word.isWordo ? palette.warning : palette.success,
        word.isWordo ? 22 : 14
      );
      const label = word.isWordo ? `WORDO! +${result.delta}` : `+${result.delta}`;
      particles.spawnPopup(
        word.x,
        word.y - 10,
        label,
        word.isWordo ? palette.warning : palette.success,
        {
          subtext: result.speedLabel || null,
          size: word.isWordo ? 22 : 18,
        }
      );
      for (let i = 0; i < result.bonuses.length; i++) {
        const b = result.bonuses[i];
        audio.sfx.playSynergyBurst();
        particles.spawnPopup(word.x, word.y - 36 - i * 24, b.label, palette.accent, {
          bg: palette.surface1,
          size: 14,
          maxLife: 1500,
        });
      }
      announce(`Found ${word.text}, plus ${result.delta} points.`);
      if (mp.isActive()) {
        mp.sendWordClaim(word.text, result.delta, word.isWordo);
        mp.sendScoreUpdate({
          score: state.scoring.score,
          found: state.scoring.validFound,
          streak: state.scoring.streak,
          lastWord: word.text,
        });
        if (word.isWordo || result.bonuses.some((b) => b.type === 'synergy' || b.type === 'twin')) {
          mp.sendSabotage(2, word.isWordo ? 'Wordo' : 'Synergy');
        }
      }
    } else if (evt.type === 'decoyStruck') {
      const { word, result } = evt;
      audio.sfx.playRedPenStrike();
      particles.spawnStampBurst(word.x, word.y, palette.accent, 8);
      particles.spawnPopup(word.x, word.y - 8, `✓ +${result.delta}`, palette.accent, { size: 15 });
      for (const b of result.bonuses) {
        audio.sfx.playSynergyBurst();
        particles.spawnPopup(word.x, word.y - 34, b.label, palette.warning, {
          bg: palette.surface1,
          size: 14,
          maxLife: 1500,
        });
      }
      if (mp.isActive()) {
        mp.sendScoreUpdate({
          score: state.scoring.score,
          found: state.scoring.validFound,
          streak: state.scoring.streak,
        });
        if (result.bonuses.some((b) => b.type === 'synergy' || b.type === 'twin')) {
          mp.sendSabotage(2, 'Synergy');
        }
      }
    } else if (evt.type === 'falsePositive' || evt.type === 'falseNegative') {
      const { word, result } = evt;
      if (result.shielded) {
        audio.sfx.playPowerup();
        particles.spawnPopup(word.x, word.y - 10, '🛡️ Shielded!', palette.accent, {
          bg: palette.surface1,
        });
      } else {
        audio.sfx.playFalsePenalty();
        particles.spawnStampBurst(word.x, word.y, palette.danger, 10);
        const sub =
          evt.type === 'falseNegative'
            ? state.content === 'math'
              ? `${word.text} is TRUE!`
              : `${word.text} is a real word!`
            : result.correction
              ? state.content === 'math'
                ? result.correction.hint
                : `${word.text} → ${result.correction.word}`
              : 'Gobbledygook!';
        particles.spawnPopup(word.x, word.y - 14, `${result.delta}`, palette.danger, {
          subtext: sub,
          bg: palette.surface1,
          maxLife: 1700,
          vy: -22,
        });
        announce(`Mistake: ${sub}, ${result.delta} points.`);
      }
    } else if (evt.type === 'collisions') {
      audio.sfx.playWordCollide();
      for (const c of evt.contacts.slice(0, 3)) {
        particles.spawnCollisionSpark(c.x, c.y, palette.border);
      }
    } else if (evt.type === 'powerupGranted') {
      const def = POWERUP_DEFS[evt.id];
      audio.sfx.playPowerup();
      if (def) {
        particles.spawnPopup(evt.x, evt.y - 42, `${def.icon} ${def.name}!`, palette.warning, {
          bg: palette.surface1,
          size: 15,
          maxLife: 1400,
        });
      }
    } else if (evt.type === 'powerupActivated') {
      const def = POWERUP_DEFS[evt.id];
      audio.sfx.playPowerup();
      if (def) showStageBanner(`${def.icon} ${def.name} Activated!`, 1400);
      if (evt.purged) {
        for (const w of evt.purged) {
          particles.spawnStampBurst(w.x, w.y, palette.accent, 6);
        }
      }
    } else if (evt.type === 'cleanSweep') {
      particles.spawnPopup(evt.x, evt.y - 46, `Clean Sweep! +${evt.bonus}`, palette.success, {
        bg: palette.surface1,
        size: 14,
      });
    } else if (evt.type === 'wordoSpawn') {
      showStageBanner('🔴⚪ Spot the striped Wordo!', 1800);
    } else if (evt.type === 'timeTick') {
      audio.sfx.playTimeTick();
    } else if (evt.type === 'roundEnd') {
      if (mp.isActive()) {
        mp.sendScoreUpdate(
          {
            score: state.scoring.score,
            found: state.scoring.validFound,
            streak: state.scoring.streak,
            finished: true,
          },
          true
        );
      }
      if (evt.outcome === 'won') audio.sfx.playStageClear();
      else audio.sfx.playRoundLost();
      openEndModal(evt.outcome);
    }
    updateHud();
  }

  function resizeCanvas() {
    const rect = wrap.getBoundingClientRect();
    canvasWidth = Math.max(300, rect.width);
    canvasHeight = Math.max(240, rect.height);
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(canvasWidth * dpr);
    canvas.height = Math.round(canvasHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    state.setBounds({ left: 14, top: 14, right: canvasWidth - 14, bottom: canvasHeight - 14 });
  }

  new ResizeObserver(() => resizeCanvas()).observe(wrap);
  resizeCanvas();

  // Modal helpers
  const allModals = [
    els.modalWelcome,
    els.modalPause,
    els.modalSettings,
    els.modalHelp,
    els.modalEnd,
  ];
  function getOpenModal() {
    return allModals.find((m) => !m.hidden) || null;
  }
  function closeAllModals() {
    allModals.forEach((m) => {
      m.hidden = true;
    });
  }
  function openModal(modal) {
    closeAllModals();
    modal.hidden = false;
  }

  function syncUrlAndPrefs() {
    const isCustom = activeConfig.diff === 'custom';
    const c = sanitizeCustomParams(activeConfig.customParams);
    urlSettings.write({
      mode: activeConfig.mode,
      content: activeConfig.content,
      classic: activeConfig.classic,
      difficulty: activeConfig.diff,
      stage: activeConfig.stage,
      seed: activeConfig.seed,
      cPop: isCustom ? c.populationScale : DEFAULT_CUSTOM_PARAMS.populationScale,
      cQuota: isCustom ? c.quota : DEFAULT_CUSTOM_PARAMS.quota,
      cLife: isCustom ? c.lifetimeMs : DEFAULT_CUSTOM_PARAMS.lifetimeMs,
      cDur: isCustom ? c.durationSec : DEFAULT_CUSTOM_PARAMS.durationSec,
      cSpd: isCustom ? c.speedMult : DEFAULT_CUSTOM_PARAMS.speedMult,
      cTf: isCustom ? c.validRatio : DEFAULT_CUSTOM_PARAMS.validRatio,
      cTier: isCustom ? c.complexity : DEFAULT_CUSTOM_PARAMS.complexity,
      cPen: isCustom ? c.falsePenalty : DEFAULT_CUSTOM_PARAMS.falsePenalty,
      cCol: isCustom ? c.collisions : DEFAULT_CUSTOM_PARAMS.collisions,
    });
    prefs = savePrefs({
      lastMode: activeConfig.mode,
      lastContent: activeConfig.content,
      lastClassic: activeConfig.classic,
      lastDiff: activeConfig.diff,
      customParams: c,
    });
  }

  function startNewRound(overrides = {}) {
    Object.assign(activeConfig, overrides);
    if (overrides.customParams) {
      activeConfig.customParams = sanitizeCustomParams(overrides.customParams);
    }
    syncUrlAndPrefs();
    closeAllModals();
    particles.clear();
    state.comfortTilt = Boolean(prefs.comfortTilt || isReducedMotion());
    state.startRound({
      mode: activeConfig.mode,
      content: activeConfig.content,
      classic: activeConfig.classic,
      diff: activeConfig.diff,
      customParams: activeConfig.customParams,
      stage: activeConfig.stage,
      seed: activeConfig.seed || undefined,
      bounds: { left: 14, top: 14, right: canvasWidth - 14, bottom: canvasHeight - 14 },
    });
    const stage = state.getActiveStage();
    const itemNoun = state.content === 'math' ? 'true equations' : 'valid words';
    if (state.classic) {
      showStageBanner(`Classic Page — Find all ${state.quota} ${itemNoun}!`, 2400);
    } else if (state.mode === 'endless') {
      showStageBanner('Endless Crowd — Keep your focus hearts!', 2200);
    } else if (state.mode === 'daily') {
      showStageBanner(`Daily Crowd (${state.seed})`, 2200);
    } else {
      const mathTag = state.content === 'math' ? ' · Math' : '';
      showStageBanner(`Stage ${stage.id}: ${stage.name}${mathTag}`, 2200);
    }
    updateHud();
  }

  function updateHud() {
    els.score.textContent = state.scoring.score.toLocaleString();
    if (state.mode === 'endless' && !state.classic) {
      els.progressLabel.textContent = 'Hearts';
      els.progress.textContent =
        '♥'.repeat(state.hearts) + '♡'.repeat(Math.max(0, state.maxHearts - state.hearts));
    } else {
      els.progressLabel.textContent = 'Found';
      els.progress.textContent = `${state.scoring.validFound}/${Number.isFinite(state.quota) ? state.quota : '∞'}`;
    }

    if (state.classic) {
      els.timer.textContent = formatTime(state.elapsedMs);
    } else {
      els.timer.textContent = formatTime(state.timeLeftMs);
    }

    const mult = state.scoring.getStreakMultiplier();
    els.streak.textContent = `${mult}× (${state.scoring.streak})`;

    const badges = [];
    if (state.classic) badges.push('CLASSIC');
    else if (state.mode === 'daily') badges.push('DAILY');
    if (state.content === 'math') badges.push('MATH');
    if (badges.length > 0) {
      els.modeBadge.textContent = badges.join(' · ');
      els.modeBadge.hidden = false;
    } else {
      els.modeBadge.hidden = true;
    }

    // Powerups bar (hidden in Classic mode)
    els.bottomBar.hidden = state.classic;
    els.powerFill.style.width = `${Math.min(100, state.scoring.powerupGauge)}%`;

    els.powerSlots.forEach((btn, idx) => {
      const id = state.powerups.slots[idx];
      const iconEl = btn.querySelector('.slot-icon');
      if (id && POWERUP_DEFS[id]) {
        btn.disabled = false;
        iconEl.textContent = POWERUP_DEFS[id].icon;
        btn.title = `${POWERUP_DEFS[id].name} (${idx + 1}): ${POWERUP_DEFS[id].description}`;
      } else {
        btn.disabled = true;
        iconEl.textContent = '—';
        btn.title = `Powerup slot ${idx + 1} (empty)`;
      }
    });

    const buffs = [];
    if (state.powerups.isFrozen())
      buffs.push(`❄️ ${(state.powerups.active.freezeMs / 1000).toFixed(1)}s`);
    if (state.powerups.isLoupeActive())
      buffs.push(`🔍 ${(state.powerups.active.loupeMs / 1000).toFixed(1)}s`);
    if (state.powerups.isDoubleInkActive())
      buffs.push(`✨ 2× ${(state.powerups.active.doubleInkMs / 1000).toFixed(1)}s`);
    if (state.powerups.hasShield()) buffs.push(`🛡️ ×${state.powerups.active.shieldCharges}`);
    els.activeBuffs.textContent = buffs.join(' · ');
  }

  function openEndModal(outcome) {
    const titleEl = document.getElementById('end-title');
    const starsEl = document.getElementById('end-stars');
    const statsEl = document.getElementById('end-stats');
    const reviewEl = document.getElementById('mistake-review');
    const listEl = document.getElementById('mistake-list');
    const primaryBtn = document.getElementById('btn-end-primary');

    const scoreRes = recordScore(
      state.mode,
      state.classic,
      state.diffId,
      state.scoring.score,
      state.content
    );
    const best = getBestScore(state.mode, state.classic, state.diffId, state.content);
    const stars = state.getStarRating();

    if (outcome === 'won') {
      titleEl.textContent = scoreRes.isNewBest ? 'New Best! Stage Clear!' : 'Stage Clear!';
      starsEl.textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
      starsEl.hidden = false;
    } else {
      titleEl.textContent = state.mode === 'endless' ? 'Out of Focus!' : "Time's Up!";
      starsEl.hidden = true;
    }

    statsEl.innerHTML = `
      <div class="end-stat"><span>Score</span><strong>${state.scoring.score.toLocaleString()}</strong></div>
      <div class="end-stat"><span>Best</span><strong>${best.toLocaleString()}</strong></div>
      <div class="end-stat"><span>Accuracy</span><strong>${state.scoring.getAccuracy()}%</strong></div>
      <div class="end-stat"><span>Best Streak</span><strong>${state.scoring.bestStreak}</strong></div>
    `;

    const mistakes = state.scoring.mistakeLog.slice(0, 5);
    if (mistakes.length > 0) {
      listEl.innerHTML = mistakes
        .map(
          (m) =>
            `<li><strong>${m.clicked}</strong> → <strong>${m.correction}</strong> <em>(${m.hint})</em></li>`
        )
        .join('');
      reviewEl.hidden = false;
    } else {
      reviewEl.hidden = true;
    }

    const canAdvance =
      outcome === 'won' &&
      state.mode === 'campaign' &&
      !state.classic &&
      state.stageNum < STAGES.length;
    primaryBtn.textContent = canAdvance ? `Next Stage (${state.stageNum + 1})` : 'Play Again';
    primaryBtn.dataset.action = canAdvance ? 'next' : 'replay';

    openModal(els.modalEnd);
  }

  // Input controller
  const input = new InputController(canvas, state, {
    onUserGesture: () => audio.unlockAndStart(),
    onEscape: () => {
      const open = getOpenModal();
      if (open && open !== els.modalWelcome && open !== els.modalEnd) {
        closeAllModals();
        if (state.status === 'paused') state.resume();
      } else if (state.status === 'playing') {
        openPause();
      } else if (state.status === 'paused') {
        closeAllModals();
        state.resume();
      }
    },
    onTogglePause: () => {
      if (state.status === 'playing') openPause();
      else if (state.status === 'paused') {
        closeAllModals();
        state.resume();
      }
    },
    onToggleHelp: () => {
      if (!els.modalHelp.hidden) {
        closeAllModals();
        if (state.status === 'paused') state.resume();
      } else {
        if (state.status === 'playing') state.pause();
        openModal(els.modalHelp);
      }
    },
    onToggleMute: () => audio.toggleMute(),
    onRestart: () => {
      if (state.status === 'playing' || state.status === 'paused') {
        startNewRound();
      }
    },
    onPrimaryCta: () => {
      if (!els.modalWelcome.hidden) {
        audio.unlockAndStart();
        startNewRound();
        return true;
      }
      if (!els.modalEnd.hidden) {
        document.getElementById('btn-end-primary').click();
        return true;
      }
      if (!els.modalPause.hidden) {
        closeAllModals();
        state.resume();
        return true;
      }
      return false;
    },
    onRedPenChange: (active) => {
      els.btnRedPen.setAttribute('aria-pressed', String(active));
      els.redPenLabel.textContent = active ? 'ON' : 'OFF';
    },
  });

  function openPause() {
    state.pause();
    const stage = state.getActiveStage();
    const diff = getDifficulty(state.diffId, state.customParams);
    document.getElementById('pause-summary').textContent = state.classic
      ? `Classic Static Page · ${diff.label}`
      : `${state.mode === 'campaign' ? `Stage ${stage.id}: ${stage.name}` : state.mode.toUpperCase()} · ${diff.label}`;
    openModal(els.modalPause);
  }

  function renderThemeSwatches(activeId = currentThemeId) {
    const container = document.getElementById('theme-swatches');
    if (!container) return;
    container.innerHTML = '';
    for (const t of THEME_MANIFEST) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `swatch-btn${t.id === activeId ? ' active' : ''}`;
      btn.textContent = THEME_LABELS[t.id] || t.label || t.id;
      btn.addEventListener('click', () => {
        themeSync.select(t.id);
      });
      container.appendChild(btn);
    }
  }

  function syncCustomSliderLabels(c) {
    document.getElementById('val-c-pop').textContent = `${c.populationScale.toFixed(1)}×`;
    document.getElementById('val-c-quota').textContent = String(c.quota);
    document.getElementById('val-c-life').textContent = `${(c.lifetimeMs / 1000).toFixed(1)}s`;
    document.getElementById('val-c-dur').textContent = `${c.durationSec}s`;
    document.getElementById('val-c-spd').textContent =
      c.speedMult === 0 ? 'Static (0×)' : `${c.speedMult.toFixed(1)}×`;
    document.getElementById('val-c-tf').textContent = `${Math.round(c.validRatio * 100)}% true`;
    document.getElementById('val-c-tier').textContent =
      `Tier ${c.complexity} (${TIER_NAMES[c.complexity]})`;
    document.getElementById('val-c-pen').textContent = `-${c.falsePenalty}`;
  }

  function readCustomSliders() {
    return sanitizeCustomParams({
      populationScale: Number(document.getElementById('set-c-pop').value),
      quota: Number(document.getElementById('set-c-quota').value),
      lifetimeMs: Number(document.getElementById('set-c-life').value),
      durationSec: Number(document.getElementById('set-c-dur').value),
      speedMult: Number(document.getElementById('set-c-spd').value),
      validRatio: Number(document.getElementById('set-c-tf').value),
      complexity: Number(document.getElementById('set-c-tier').value),
      falsePenalty: Number(document.getElementById('set-c-pen').value),
      collisions: document.getElementById('set-c-col').checked,
    });
  }

  function writeCustomSliders(c) {
    document.getElementById('set-c-pop').value = String(c.populationScale);
    document.getElementById('set-c-quota').value = String(c.quota);
    document.getElementById('set-c-life').value = String(c.lifetimeMs);
    document.getElementById('set-c-dur').value = String(c.durationSec);
    document.getElementById('set-c-spd').value = String(c.speedMult);
    document.getElementById('set-c-tf').value = String(c.validRatio);
    document.getElementById('set-c-tier').value = String(c.complexity);
    document.getElementById('set-c-pen').value = String(c.falsePenalty);
    document.getElementById('set-c-col').checked = Boolean(c.collisions);
    syncCustomSliderLabels(c);
  }

  function populateSettingsModal() {
    document.getElementById('set-content').value = activeConfig.content;
    document.getElementById('set-classic').checked = activeConfig.classic;
    document.getElementById('set-mode').value = activeConfig.mode;
    document.getElementById('set-stage').value = String(activeConfig.stage);
    document.getElementById('set-diff').value = activeConfig.diff;
    document.getElementById('custom-diff-panel').hidden = activeConfig.diff !== 'custom';
    writeCustomSliders(sanitizeCustomParams(activeConfig.customParams));
    document.getElementById('set-seed').value = activeConfig.seed;
    document.getElementById('set-comfort-tilt').checked = Boolean(prefs.comfortTilt);
    document.getElementById('set-reduced-motion').checked = Boolean(prefs.reducedMotion);
    renderThemeSwatches();
  }

  function syncWelcomeControls() {
    document.querySelectorAll('[data-content]').forEach((b) => {
      b.classList.toggle('active', b.dataset.content === activeConfig.content);
    });
    const subEl = document.getElementById('welcome-subtitle');
    if (subEl) {
      subEl.textContent =
        activeConfig.content === 'math'
          ? 'Proof-check equations & inequalities (like 2×4 > 6) in a bustling crowd before they fade!'
          : 'Spot real English words in a bustling crowd of gobbledygook & tricky misspellings.';
    }
    document.querySelectorAll('[data-classic]').forEach((b) => {
      b.classList.toggle('active', (b.dataset.classic === '1') === activeConfig.classic);
    });
    document.getElementById('ruleset-hint').textContent = activeConfig.classic
      ? 'Calm static word-cloud page — zero timers, zero collisions, find every valid word.'
      : 'Animated pop-in/fade crowd, moving collisions, powerups & True/False combos.';
    document.getElementById('welcome-mode-group').hidden = activeConfig.classic;

    document.querySelectorAll('[data-mode]').forEach((b) => {
      b.classList.toggle('active', b.dataset.mode === activeConfig.mode);
    });
    const welcomeDiffEl = document.getElementById('welcome-diff');
    if (welcomeDiffEl && welcomeDiffEl.value !== activeConfig.diff) {
      welcomeDiffEl.value = activeConfig.diff;
    }
    const setDiffEl = document.getElementById('set-diff');
    if (setDiffEl && setDiffEl.value !== activeConfig.diff) {
      setDiffEl.value = activeConfig.diff;
    }
    document.getElementById('diff-summary').textContent =
      activeConfig.diff === 'custom'
        ? formatCustomSummary(activeConfig.customParams)
        : getDifficulty(activeConfig.diff, activeConfig.customParams).summary;
    const custBtn = document.getElementById('btn-welcome-customize');
    if (custBtn) custBtn.hidden = activeConfig.diff !== 'custom';
  }

  function populateDifficultySelect(selectEl, syncApi) {
    if (!selectEl) return;
    syncApi.populateSelect(selectEl);
    const customGroup = document.createElement('optgroup');
    customGroup.label = 'Custom';
    const customOpt = document.createElement('option');
    customOpt.value = 'custom';
    customOpt.textContent = 'Custom…';
    customGroup.appendChild(customOpt);
    selectEl.appendChild(customGroup);
    selectEl.value = activeConfig.diff;
  }

  let difficultySyncReady = false;
  const difficultySync = createDifficultySync({
    onApply(info, { source }) {
      if (source === 'boot' || source === 'url') {
        if (!urlRequestedCustom) {
          activeConfig.diff = info.id;
        }
        return;
      }
      activeConfig.diff = info.id;
      if (difficultySyncReady) {
        urlSettings.write({ difficulty: info.id });
        prefs = savePrefs({ lastDiff: info.id });
        document.getElementById('custom-diff-panel').hidden = true;
        syncWelcomeControls();
        if (source === 'bar' || source === 'storage') {
          if (state.status === 'playing' || state.status === 'paused') {
            const cfg = getDifficultyConfig(info.id);
            state.diffId = info.id;
            state.scoring.falsePenalty = cfg.falsePenalty;
            showStageBanner(
              state.classic
                ? `Difficulty: ${info.label} (applies next round)`
                : `Difficulty: ${info.label}`,
              2000
            );
          }
        }
      }
    },
  });
  difficultySyncReady = true;

  populateDifficultySelect(document.getElementById('welcome-diff'), difficultySync);
  populateDifficultySelect(document.getElementById('set-diff'), difficultySync);

  // Bind DOM buttons
  document.querySelectorAll('[data-content]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeConfig.content = btn.dataset.content === 'math' ? 'math' : 'words';
      syncWelcomeControls();
    });
  });
  document.querySelectorAll('[data-classic]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeConfig.classic = btn.dataset.classic === '1';
      syncWelcomeControls();
    });
  });
  document.querySelectorAll('[data-mode]').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeConfig.mode = btn.dataset.mode;
      syncWelcomeControls();
    });
  });
  document.getElementById('welcome-diff').addEventListener('change', (e) => {
    const nextDiff = normalizeGameDifficulty(e.target.value);
    if (nextDiff === 'custom') {
      activeConfig.diff = 'custom';
      urlSettings.write({ difficulty: 'custom' });
      syncWelcomeControls();
    } else {
      difficultySync.set(nextDiff);
    }
  });

  document.getElementById('btn-play').addEventListener('click', () => {
    audio.unlockAndStart();
    startNewRound();
  });
  document
    .getElementById('btn-welcome-help')
    .addEventListener('click', () => openModal(els.modalHelp));
  document.getElementById('btn-welcome-customize').addEventListener('click', () => {
    populateSettingsModal();
    openModal(els.modalSettings);
  });

  document.getElementById('set-diff').addEventListener('change', (e) => {
    const nextDiff = normalizeGameDifficulty(e.target.value);
    document.getElementById('custom-diff-panel').hidden = nextDiff !== 'custom';
    if (nextDiff !== 'custom') {
      difficultySync.set(nextDiff);
    } else {
      activeConfig.diff = 'custom';
      syncWelcomeControls();
    }
  });

  [
    'set-c-pop',
    'set-c-quota',
    'set-c-life',
    'set-c-dur',
    'set-c-spd',
    'set-c-tf',
    'set-c-tier',
    'set-c-pen',
    'set-c-col',
  ].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('input', () => {
      const c = readCustomSliders();
      syncCustomSliderLabels(c);
      activeConfig.customParams = c;
      activeConfig.diff = 'custom';
      document.getElementById('set-diff').value = 'custom';
      syncWelcomeControls();
    });
  });

  els.btnPause.addEventListener('click', () => {
    if (state.status === 'playing') openPause();
    else if (state.status === 'paused') {
      closeAllModals();
      state.resume();
    }
  });
  els.btnRestart.addEventListener('click', () => startNewRound());
  els.btnSettings.addEventListener('click', () => {
    if (state.status === 'playing') state.pause();
    populateSettingsModal();
    openModal(els.modalSettings);
  });
  els.btnMute.addEventListener('click', () => audio.toggleMute());
  els.btnHelp.addEventListener('click', () => {
    if (state.status === 'playing') state.pause();
    openModal(els.modalHelp);
  });
  els.btnRedPen.addEventListener('click', () => input.toggleRedPen());

  els.powerSlots.forEach((btn) => {
    btn.addEventListener('click', () => {
      audio.unlockAndStart();
      state.usePowerupSlot(Number(btn.dataset.slot));
    });
  });

  document.getElementById('btn-resume').addEventListener('click', () => {
    closeAllModals();
    state.resume();
  });
  document.getElementById('btn-pause-restart').addEventListener('click', () => startNewRound());
  document.getElementById('btn-pause-settings').addEventListener('click', () => {
    populateSettingsModal();
    openModal(els.modalSettings);
  });
  document.getElementById('btn-pause-menu').addEventListener('click', () => {
    state.status = 'welcome';
    syncWelcomeControls();
    openModal(els.modalWelcome);
  });

  document.getElementById('btn-settings-apply').addEventListener('click', () => {
    prefs = savePrefs({
      comfortTilt: document.getElementById('set-comfort-tilt').checked,
      reducedMotion: document.getElementById('set-reduced-motion').checked,
    });
    particles.reducedMotion = isReducedMotion();
    const chosenDiff = normalizeGameDifficulty(document.getElementById('set-diff').value);
    if (chosenDiff !== 'custom') {
      difficultySync.set(chosenDiff);
    }
    startNewRound({
      content: document.getElementById('set-content').value === 'math' ? 'math' : 'words',
      classic: document.getElementById('set-classic').checked,
      mode: document.getElementById('set-mode').value,
      stage: Number(document.getElementById('set-stage').value) || 1,
      diff: chosenDiff,
      customParams: readCustomSliders(),
      seed: document.getElementById('set-seed').value.trim(),
    });
  });

  document.getElementById('btn-settings-reset').addEventListener('click', () => {
    prefs = resetPrefs();
    particles.reducedMotion = isReducedMotion();
    Object.assign(activeConfig, {
      mode: 'campaign',
      content: 'words',
      classic: false,
      diff: DEFAULT_DIFFICULTY,
      customParams: { ...DEFAULT_CUSTOM_PARAMS },
      stage: 1,
      seed: '',
    });
    difficultySync.set(DEFAULT_DIFFICULTY);
    populateSettingsModal();
    syncWelcomeControls();
  });

  document.getElementById('set-mute').addEventListener('change', (e) => {
    audio.setPrefs({ muted: e.target.checked });
  });
  document.getElementById('set-music').addEventListener('change', (e) => {
    audio.setPrefs({ musicMuted: !e.target.checked });
  });
  document.getElementById('set-sfx').addEventListener('change', (e) => {
    audio.setPrefs({ sfxMuted: !e.target.checked });
  });
  document.getElementById('set-volume').addEventListener('input', (e) => {
    audio.setPrefs({ volume: Number(e.target.value) });
  });
  document.getElementById('btn-toggle-synth').addEventListener('click', () => {
    els.synthDrawer.hidden = !els.synthDrawer.hidden;
  });
  document.getElementById('btn-close-synth').addEventListener('click', () => {
    els.synthDrawer.hidden = true;
  });

  document.getElementById('btn-end-primary').addEventListener('click', (e) => {
    const action = e.currentTarget.dataset.action;
    if (action === 'next') {
      startNewRound({ stage: Math.min(STAGES.length, state.stageNum + 1), seed: '' });
    } else {
      startNewRound({ seed: '' });
    }
  });
  document
    .getElementById('btn-end-replay')
    .addEventListener('click', () => startNewRound({ seed: state.seed }));
  document.getElementById('btn-end-share').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    urlSettings.write({
      mode: state.mode,
      content: state.content,
      classic: state.classic,
      difficulty: state.diffId,
      stage: state.stageNum,
      seed: state.seed,
    });
    try {
      await navigator.clipboard.writeText(window.location.href);
      btn.textContent = 'Link Copied!';
      setTimeout(() => {
        btn.textContent = 'Share Setup';
      }, 1500);
    } catch {
      btn.textContent = 'URL Updated';
    }
  });

  document.querySelectorAll('[data-close]').forEach((btn) => {
    btn.addEventListener('click', () => {
      closeAllModals();
      if (state.status === 'paused') state.resume();
    });
  });

  // Backdrop click to dismiss non-welcome modals
  [els.modalPause, els.modalSettings, els.modalHelp].forEach((backdropEl) => {
    backdropEl.addEventListener('click', (e) => {
      if (e.target === backdropEl) {
        closeAllModals();
        if (state.status === 'paused') state.resume();
      }
    });
  });

  // Auto-pause & suspend audio on tab hide
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (state.status === 'playing') openPause();
      audio.suspendForBackground();
    } else {
      audio.resumeFromBackground();
    }
  });

  // Main animation loop
  let lastTs = performance.now();
  let hudAccum = 0;

  function frame(ts) {
    const dtMs = Math.min(50, Math.max(0, ts - lastTs));
    lastTs = ts;

    if (state.status === 'playing') {
      state.step(dtMs);
      hudAccum += dtMs;
      if (hudAccum >= 120) {
        hudAccum = 0;
        updateHud();
      }
      audio.update(dtMs / 1000, {
        streak: state.scoring.streak,
        stageNum: state.getActiveStage().id,
        hurry: Number.isFinite(state.timeLeftMs) && state.timeLeftMs < 15000,
        doubleInk: state.powerups.isDoubleInkActive(),
      });
    }

    particles.step(dtMs);
    renderer.render(ctx, canvasWidth, canvasHeight, state, palette, {
      hoveredWordId: input.hoveredWordId,
      focusedWordId: input.focusedWordId,
      pointer: input.pointer,
      redPenActive: input.redPenActive,
    });

    requestAnimationFrame(frame);
  }

  // Multiplayer adapter (zero network activity unless ?room= or Multiplayer pill clicked)
  const mp = createMultiplayerAdapter({
    getSettings: () => ({
      stage: activeConfig.stage,
      diff: activeConfig.diff,
      customParams: activeConfig.diff === 'custom' ? activeConfig.customParams : undefined,
      classic: activeConfig.classic,
      content: activeConfig.content,
    }),
    onStartRound: (launchCfg, meta) => {
      startNewRound(launchCfg);
      if (meta.rematch) {
        showStageBanner('New Multiplayer Round!', 2000);
      }
    },
    onRemoteClaim: ({ word, playerName, points, replayed }) => {
      const removed = state.applyRemoteClaim(word);
      if (removed && !replayed) {
        particles.spawnStampBurst(removed.x, removed.y, palette.accent, 10);
        particles.spawnPopup(removed.x, removed.y - 10, `${playerName}: ${word}`, palette.accent, {
          subtext: `+${points}`,
          bg: palette.surface1,
          size: 14,
        });
      }
    },
    onSabotage: ({ count, fromName }) => {
      const added = state.injectSabotageTypos(count);
      if (added.length > 0) {
        audio.sfx.playFalsePenalty();
        showStageBanner(`⚡ ${fromName} sent ${added.length} tricky typos!`, 2000);
      }
    },
    onBanner: (msg) => showStageBanner(msg, 2400),
  });

  // Expose lightweight debug hook for E2E verification
  window.__WHERES_WORDO__ = { state, startNewRound, getStage, mp, difficultySync };

  // Standardized read-only playtest observation adapter (visible words & coordinates only; NEVER exposes isValid/correction)
  window.__cognotikPlaytest = Object.freeze({
    version: 1,
    gameId: 'wheres-wordy',
    getConfig() {
      const diffId = state.diffId || difficultySync.get();
      const diff = state.getActiveDifficulty();
      const params = new URLSearchParams();
      if (diffId && diffId !== DEFAULT_DIFFICULTY) params.set('difficulty', diffId);
      if (state.seed) params.set('seed', state.seed);
      if (state.classic) params.set('classic', '1');
      const qs = params.toString();
      return {
        difficultyId: diffId,
        levelOrMode: state.classic ? 'classic' : `${state.mode}-S${state.stageNum}`,
        seed: state.seed || undefined,
        params: {
          lifetimeMs: diff.lifetimeMs,
          speedMult: diff.speedMult,
          populationScale: diff.populationScale,
          validRatio: diff.validRatio,
          falsePenalty: diff.falsePenalty,
          decoyShift: diff.decoyShift,
          timerScale: diff.timerScale,
        },
        shareUrl: qs ? `../../index.html?${qs}` : '../../index.html',
      };
    },
    getPhase() {
      if (state.status === 'won') return 'won';
      if (state.status === 'lost') return 'lost';
      if (state.status === 'paused') return 'paused';
      if (state.status === 'welcome') return 'title';
      return 'playing';
    },
    getMetrics() {
      const found = state.scoring?.validFound ?? 0;
      const quota = state.quota || 12;
      const mistakes = (state.scoring?.falsePositives ?? 0) + (state.scoring?.falseNegatives ?? 0);
      return {
        score: state.scoring?.score ?? 0,
        elapsedMs: Math.round(state.elapsedMs ?? 0),
        lives: state.hearts,
        moves: found + mistakes,
        progress: quota > 0 ? Math.min(1, found / quota) : 0,
        mistakes,
        custom: {
          found,
          quota,
          streak: state.scoring?.streak ?? 0,
          accuracy: state.scoring?.getAccuracy?.() ?? 100,
          stage: state.stageNum,
        },
      };
    },
    getVisibleState() {
      const rect = canvas.getBoundingClientRect();
      const visibleWords = state.words
        .filter((w) => w.state === 'active')
        .map((w) => ({
          id: w.id,
          text: w.text,
          x: w.x,
          y: w.y,
          clientX: Math.round(rect.left + w.x),
          clientY: Math.round(rect.top + w.y),
          ageMs: Math.round(w.ageMs ?? 0),
          lifetimeMs: Number.isFinite(w.lifetimeMs) ? Math.round(w.lifetimeMs) : -1,
        }));
      return {
        ready: state.status === 'playing' && rect.width > 0 && rect.height > 0,
        content: state.content,
        canvasRect: { x: rect.left, y: rect.top, width: rect.width, height: rect.height },
        words: visibleWords,
      };
    },
  });

  syncWelcomeControls();
  const hasRoomParam =
    new URLSearchParams(window.location.search).has('room') && Boolean(window.CognotikMultiplayer);
  if (urlCfg.autostart && !hasRoomParam) {
    startNewRound();
  }
  requestAnimationFrame(frame);
}

boot();
