/**
 * Zero-asset, voice-budgeted Web Audio procedural SFX engine for Where's Wordo.
 */

const PENTA_SEMITONES = [0, 2, 4, 7, 9, 12, 14, 16];

export class SfxEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.volume = 0.85;
    this._lastClackMs = 0;
  }

  async unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) this.ctx = new AC();
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      try {
        await this.ctx.resume();
      } catch {
        /* ignore */
      }
    }
  }

  suspend() {
    if (this.ctx && this.ctx.state === 'running') {
      this.ctx.suspend().catch(() => {});
    }
  }

  setMuted(muted) {
    this.muted = Boolean(muted);
  }

  setVolume(vol) {
    this.volume = Math.max(0, Math.min(1, Number(vol) || 0));
  }

  _tone(freq, dur, type = 'triangle', gainPeak = 0.22, delaySec = 0) {
    if (this.muted || !this.ctx || this.ctx.state !== 'running') return;
    const now = this.ctx.currentTime + delaySec;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak * this.volume), now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  playValidCatch(streak = 1, isWordo = false) {
    const idx = Math.min(PENTA_SEMITONES.length - 1, Math.max(0, streak - 1));
    const baseFreq = 523.25 * Math.pow(2, PENTA_SEMITONES[idx] / 12);
    this._tone(baseFreq, 0.16, 'triangle', 0.24, 0);
    this._tone(baseFreq * 1.5, 0.18, 'sine', 0.14, 0.04);
    if (isWordo) {
      this._tone(baseFreq * 2, 0.24, 'sine', 0.2, 0.09);
    }
  }

  playFalsePenalty() {
    this._tone(165, 0.18, 'sawtooth', 0.18, 0);
    this._tone(128, 0.22, 'square', 0.14, 0.07);
  }

  playRedPenStrike() {
    this._tone(340, 0.07, 'triangle', 0.14, 0);
    this._tone(260, 0.08, 'sine', 0.1, 0.03);
  }

  playSynergyBurst() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((f, i) => this._tone(f, 0.2, 'sine', 0.18, i * 0.045));
  }

  playWordCollide() {
    const now = performance.now();
    if (now - this._lastClackMs < 240) return; // Rate-limit to ~4/sec
    this._lastClackMs = now;
    this._tone(210 + Math.random() * 60, 0.045, 'triangle', 0.07, 0);
  }

  playPowerup() {
    this._tone(440, 0.12, 'sine', 0.18, 0);
    this._tone(660, 0.14, 'sine', 0.18, 0.06);
    this._tone(880, 0.22, 'triangle', 0.2, 0.12);
  }

  playTimeTick() {
    this._tone(920, 0.04, 'sine', 0.09, 0);
  }

  playStageClear() {
    const notes = [523.25, 659.25, 783.99, 987.77, 1046.5];
    notes.forEach((f, i) => this._tone(f, 0.28, 'triangle', 0.22, i * 0.07));
  }

  playRoundLost() {
    const notes = [392, 349.23, 311.13, 261.63];
    notes.forEach((f, i) => this._tone(f, 0.26, 'triangle', 0.18, i * 0.09));
  }
}
