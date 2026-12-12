/**
 * 5 Tactile Powerups earned via Streaks, Twin Contrasts & Golden Wordo catches.
 */

export const POWERUP_DEFS = {
  freeze: {
    id: 'freeze',
    name: 'Time Freeze',
    icon: '❄️',
    durationMs: 5000,
    description: 'Halts word movement, rotation, and fade timers for 5s.',
  },
  purge: {
    id: 'purge',
    name: 'Decoy Purge',
    icon: '🧹',
    durationMs: 0,
    description: 'Instantly red-pens and clears 50% of decoys on screen.',
  },
  loupe: {
    id: 'loupe',
    name: 'Loupe Spotlight',
    icon: '🔍',
    durationMs: 3500,
    description: 'Highlights active valid words with a golden shimmer for 3.5s.',
  },
  shield: {
    id: 'shield',
    name: 'Spell Shield',
    icon: '🛡️',
    durationMs: 0,
    description: 'Absorbs your next false-positive penalty and protects your streak.',
  },
  doubleInk: {
    id: 'doubleInk',
    name: 'Double Ink',
    icon: '✨',
    durationMs: 8000,
    description: 'Doubles all points for 8s and spawns a bonus striped Wordo!',
  },
};

export const POWERUP_IDS = Object.keys(POWERUP_DEFS);
export const MAX_SLOTS = 3;

export class PowerupManager {
  constructor() {
    this.reset();
  }

  reset() {
    /** @type {string[]} */
    this.slots = [];
    this.active = {
      freezeMs: 0,
      loupeMs: 0,
      doubleInkMs: 0,
      shieldCharges: 0,
    };
  }

  /**
   * Grant a deterministic random powerup into the next free slot (or auto-trigger
   * if slots are full).
   * @param {() => number} rng
   * @returns {{ id: string, slotted: boolean }}
   */
  grantRandom(rng) {
    const candidates = POWERUP_IDS.filter(
      (id) => !(id === 'shield' && this.active.shieldCharges >= 2)
    );
    const id = candidates[Math.floor(rng() * candidates.length)] || 'loupe';
    if (this.slots.length < MAX_SLOTS) {
      this.slots.push(id);
      return { id, slotted: true };
    }
    return { id, slotted: false };
  }

  /**
   * Activate a powerup by slot index (0..2) or direct ID.
   * @param {number | string} slotOrId
   * @returns {string | null} activated powerup ID
   */
  activate(slotOrId) {
    let id = null;
    if (typeof slotOrId === 'number') {
      if (slotOrId < 0 || slotOrId >= this.slots.length) return null;
      [id] = this.slots.splice(slotOrId, 1);
    } else if (POWERUP_DEFS[slotOrId]) {
      id = slotOrId;
    }
    if (!id) return null;

    if (id === 'freeze') {
      this.active.freezeMs = Math.max(this.active.freezeMs, POWERUP_DEFS.freeze.durationMs);
    } else if (id === 'loupe') {
      this.active.loupeMs = Math.max(this.active.loupeMs, POWERUP_DEFS.loupe.durationMs);
    } else if (id === 'doubleInk') {
      this.active.doubleInkMs = Math.max(
        this.active.doubleInkMs,
        POWERUP_DEFS.doubleInk.durationMs
      );
    } else if (id === 'shield') {
      this.active.shieldCharges += 1;
    }
    return id;
  }

  consumeShield() {
    if (this.active.shieldCharges > 0) {
      this.active.shieldCharges -= 1;
      return true;
    }
    return false;
  }

  step(dtMs) {
    if (this.active.freezeMs > 0) this.active.freezeMs = Math.max(0, this.active.freezeMs - dtMs);
    if (this.active.loupeMs > 0) this.active.loupeMs = Math.max(0, this.active.loupeMs - dtMs);
    if (this.active.doubleInkMs > 0) {
      this.active.doubleInkMs = Math.max(0, this.active.doubleInkMs - dtMs);
    }
  }

  isFrozen() {
    return this.active.freezeMs > 0;
  }

  isLoupeActive() {
    return this.active.loupeMs > 0;
  }

  isDoubleInkActive() {
    return this.active.doubleInkMs > 0;
  }

  hasShield() {
    return this.active.shieldCharges > 0;
  }
}
