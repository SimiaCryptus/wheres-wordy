import { hitTestWord } from '../engine/physics.js';

/**
 * Unified Pointer (mouse + touch + swipe-to-strike) & Keyboard Input Controller.
 * Honors Cognotik Games canonical keyboard bindings and input-focus guards.
 */
export class InputController {
  /**
   * @param {HTMLCanvasElement} canvas
   * @param {import('../engine/gameState.js').GameState} state
   * @param {object} callbacks
   */
  constructor(canvas, state, callbacks) {
    this.canvas = canvas;
    this.state = state;
    this.cb = callbacks;

    this.redPenActive = false;
    this.pointer = { x: 0, y: 0, visible: false, isTouch: false };
    this.hoveredWordId = null;
    this.focusedWordId = null;

    this._drag = null;
    this._bindEvents();
  }

  _toCanvasPoint(e) {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  _findTopWord(x, y, isTouch) {
    for (let i = this.state.words.length - 1; i >= 0; i--) {
      const w = this.state.words[i];
      if (w.state !== 'active') continue;
      if (hitTestWord(w, x, y, isTouch)) return w;
    }
    return null;
  }

  _bindEvents() {
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    this.canvas.addEventListener('pointerdown', (e) => {
      this.cb.onUserGesture?.();
      if (this.state.status !== 'playing') return;

      const pt = this._toCanvasPoint(e);
      const isTouch = e.pointerType === 'touch';
      this.pointer = { x: pt.x, y: pt.y, visible: true, isTouch };

      // Right-click or Shift+Click immediately performs Red-Pen Strike
      if (e.button === 2 || e.shiftKey) {
        this.state.handlePointAction(pt.x, pt.y, 'strike', { isTouch });
        return;
      }

      if (e.button !== 0 && !isTouch) return;

      try {
        this.canvas.setPointerCapture(e.pointerId);
      } catch {
        /* ignore */
      }

      this._drag = {
        pointerId: e.pointerId,
        startX: pt.x,
        startY: pt.y,
        isTouch,
        swiped: false,
      };
    });

    this.canvas.addEventListener('pointermove', (e) => {
      const pt = this._toCanvasPoint(e);
      const isTouch = e.pointerType === 'touch';
      this.pointer = { x: pt.x, y: pt.y, visible: true, isTouch };

      if (this.state.status === 'playing') {
        const hit = this._findTopWord(pt.x, pt.y, isTouch);
        this.hoveredWordId = hit ? hit.id : null;
      } else {
        this.hoveredWordId = null;
      }

      // Swipe-across gesture on touch or mouse triggers Red-Pen Strike on decoy
      if (this._drag && this._drag.pointerId === e.pointerId && !this._drag.swiped) {
        const dist = Math.hypot(pt.x - this._drag.startX, pt.y - this._drag.startY);
        if (dist >= 28) {
          this._drag.swiped = true;
          const midX = (pt.x + this._drag.startX) * 0.5;
          const midY = (pt.y + this._drag.startY) * 0.5;
          this.state.handlePointAction(midX, midY, 'strike', { isTouch });
        }
      }
    });

    const finishPointer = (e, cancelled = false) => {
      if (!this._drag || this._drag.pointerId !== e.pointerId) return;
      const drag = this._drag;
      this._drag = null;

      if (!cancelled && !drag.swiped && this.state.status === 'playing') {
        const pt = this._toCanvasPoint(e);
        const action = this.redPenActive ? 'strike' : 'collect';
        this.state.handlePointAction(pt.x, pt.y, action, { isTouch: drag.isTouch });
      }
    };

    this.canvas.addEventListener('pointerup', (e) => finishPointer(e, false));
    this.canvas.addEventListener('pointercancel', (e) => finishPointer(e, true));
    this.canvas.addEventListener('pointerleave', () => {
      this.pointer.visible = false;
      this.hoveredWordId = null;
    });

    // Global keyboard bindings
    window.addEventListener('keydown', (e) => this._onKeyDown(e));
  }

  _onKeyDown(e) {
    // Never intercept Alt+G (reserved for <cognotik-game-bar>) or browser shortcuts
    if (e.altKey && (e.key === 'g' || e.key === 'G')) return;

    const activeEl = document.activeElement;
    const isInput =
      activeEl &&
      (activeEl.tagName === 'INPUT' ||
        activeEl.tagName === 'TEXTAREA' ||
        activeEl.tagName === 'SELECT' ||
        activeEl.isContentEditable);

    if (e.key === 'Escape') {
      if (isInput) {
        activeEl.blur();
        return;
      }
      e.preventDefault();
      this.cb.onEscape?.();
      return;
    }

    if (isInput || e.ctrlKey || e.metaKey || e.altKey) return;

    this.cb.onUserGesture?.();

    const key = e.key;
    if (key === '?' || key === 'F1') {
      e.preventDefault();
      this.cb.onToggleHelp?.();
      return;
    }
    if (key === 'm' || key === 'M') {
      e.preventDefault();
      this.cb.onToggleMute?.();
      return;
    }
    if (key === 'p' || key === 'P') {
      e.preventDefault();
      this.cb.onTogglePause?.();
      return;
    }
    if (key === 'r' || key === 'R') {
      e.preventDefault();
      this.cb.onRestart?.();
      return;
    }
    if (key === 'f' || key === 'F') {
      e.preventDefault();
      this.toggleRedPen();
      return;
    }

    // Powerup hotkeys 1..3
    if (key === '1' || key === '2' || key === '3') {
      if (this.state.status === 'playing') {
        e.preventDefault();
        this.state.usePowerupSlot(Number(key) - 1);
      }
      return;
    }

    // Primary CTA on overlays
    if ((key === 'Enter' || key === ' ') && this.state.status !== 'playing') {
      if (this.cb.onPrimaryCta?.()) {
        e.preventDefault();
      }
      return;
    }

    // Keyboard word navigation during active play
    if (this.state.status === 'playing') {
      if (key === 'ArrowRight' || key === 'ArrowDown' || key === 'd' || key === 's') {
        e.preventDefault();
        this._cycleFocus(1);
      } else if (key === 'ArrowLeft' || key === 'ArrowUp' || key === 'a' || key === 'w') {
        e.preventDefault();
        this._cycleFocus(-1);
      } else if (key === 'Enter' || key === ' ') {
        const focused = this.state.words.find(
          (w) => w.id === this.focusedWordId && w.state === 'active'
        );
        if (focused) {
          e.preventDefault();
          this.state.interactWithWord(focused, this.redPenActive ? 'strike' : 'collect');
          this._cycleFocus(1);
        }
      } else if (key === 'Backspace' || key === 'x' || key === 'X') {
        const focused = this.state.words.find(
          (w) => w.id === this.focusedWordId && w.state === 'active'
        );
        if (focused) {
          e.preventDefault();
          this.state.interactWithWord(focused, 'strike');
          this._cycleFocus(1);
        }
      }
    }
  }

  _cycleFocus(dir) {
    const active = this.state.words.filter((w) => w.state === 'active');
    if (active.length === 0) {
      this.focusedWordId = null;
      return;
    }
    const idx = active.findIndex((w) => w.id === this.focusedWordId);
    const nextIdx = idx < 0 ? 0 : (idx + dir + active.length) % active.length;
    this.focusedWordId = active[nextIdx].id;
  }

  toggleRedPen(force) {
    this.redPenActive = force !== undefined ? Boolean(force) : !this.redPenActive;
    this.cb.onRedPenChange?.(this.redPenActive);
  }
}
