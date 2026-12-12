import { defineTartletPlayer } from '../../vendor/tartlet-player.mjs';
import { createAudioSync } from './audioSync.js';
import { SfxEngine } from './sfxEngine.js';

/**
 * Coordinates the adaptive Tartlet soundtrack (`<tartlet-player>`), procedural
 * SfxEngine, and site-wide `cognotik:audio` bidirectional sync.
 */
export class AudioManager {
  constructor(playerElement, { onPrefsChange } = {}) {
    defineTartletPlayer();
    this.player = playerElement;
    this.sfx = new SfxEngine();
    this._onPrefsChange = typeof onPrefsChange === 'function' ? onPrefsChange : null;

    this.unlocked = false;
    this.muted = false;
    this.musicMuted = false;
    this.sfxMuted = false;
    this.volume = 1;
    this._sourceLoaded = false;
    this._paramAccum = 0;
    this._sent = {};

    this.audioSync = createAudioSync({
      onApply: (prefs) => this._applyPrefs(prefs),
    });
  }

  async loadSoundtrack(url = './audio/soundtrack.tartlet') {
    if (this._sourceLoaded || !this.player) return;
    try {
      const resp = await fetch(url);
      if (!resp.ok) return;
      this.player.source = await resp.text();
      this._sourceLoaded = true;
      this._sent = {};
    } catch {
      /* offline or unavailable */
    }
  }

  _applyPrefs(prefs) {
    this.muted = Boolean(prefs.muted);
    this.musicMuted = Boolean(prefs.muted || prefs.musicMuted);
    this.sfxMuted = Boolean(prefs.muted || prefs.sfxMuted);
    this.volume = prefs.volume ?? 1;

    this.sfx.setMuted(this.sfxMuted);
    this.sfx.setVolume(0.85 * this.volume);

    if (this.player) {
      if (this.musicMuted) {
        if (this.player.playing) this.player.stop();
      } else if (this.unlocked && !this.player.playing) {
        this.player.play().catch(() => {});
      }
    }

    this._onPrefsChange?.(prefs);
  }

  async unlockAndStart() {
    await this.sfx.unlock();
    this.unlocked = true;
    if (!this._sourceLoaded) {
      await this.loadSoundtrack();
    }
    if (!this.audioSync.isMusicMuted() && this.player && !this.player.playing) {
      this.player.play().catch(() => {});
    }
  }

  suspendForBackground() {
    this.sfx.suspend();
    if (this.player && this.player.playing) {
      this.player.stop();
    }
  }

  resumeFromBackground() {
    if (this.unlocked && !this.musicMuted && this.player && !this.player.playing) {
      this.player.play().catch(() => {});
    }
  }

  toggleMute() {
    return this.audioSync.toggleMute().muted;
  }

  setPrefs(partial) {
    return this.audioSync.set(partial);
  }

  getPrefs() {
    return this.audioSync.get();
  }

  /**
   * Batched (~5Hz) adaptive parameter updates for the Tartlet soundtrack.
   */
  update(dtSec, { streak = 0, stageNum = 1, hurry = false, doubleInk = false } = {}) {
    if (!this.unlocked || this.musicMuted || !this.player || !this.player.playing) return;
    this._paramAccum += dtSec;
    if (this._paramAccum < 0.25) return;
    this._paramAccum = 0;

    const next = {
      cutoff: Math.min(4200, Math.round((1600 + stageNum * 250 + streak * 90) / 100) * 100),
      momentum: Number(Math.min(0.42, 0.1 + stageNum * 0.03 + streak * 0.03).toFixed(2)),
      hurry: hurry || doubleInk ? 0.34 : 0,
      space: hurry ? 0.34 : 0.22,
    };

    const delta = {};
    let changed = false;
    for (const k in next) {
      if (this._sent[k] !== next[k]) {
        delta[k] = next[k];
        this._sent[k] = next[k];
        changed = true;
      }
    }
    if (changed) {
      this.player.setParams(delta);
    }
  }
}
