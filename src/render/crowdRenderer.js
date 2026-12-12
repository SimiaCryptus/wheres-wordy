import { getWordVisualPhase } from '../engine/wordEntity.js';

const FONT_STACKS = {
  sans: '700 {size}px system-ui, -apple-system, "Segoe UI", sans-serif',
  serif: '700 {size}px Georgia, "Times New Roman", serif',
  slab: '800 {size}px "Trebuchet MS", "Arial Black", sans-serif',
  mono: '700 {size}px ui-monospace, "SFMono-Regular", Menlo, monospace',
};

/**
 * Canvas 2D renderer for the bustling word cloud, striped Wordo targets,
 * fade progress bars, Loupe Spotlight, and magnifying-glass cursor reticle.
 */
export class CrowdRenderer {
  /**
   * @param {import('./backdropRenderer.js').BackdropRenderer} backdrop
   * @param {import('./particles.js').ParticleSystem} particles
   */
  constructor(backdrop, particles) {
    this.backdrop = backdrop;
    this.particles = particles;
  }

  /**
   * Render a complete frame.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   * @param {import('../engine/gameState.js').GameState} state
   * @param {object} palette
   * @param {object} uiState
   */
  render(ctx, width, height, state, palette, uiState) {
    const stage = state.getActiveStage();
    this.backdrop.draw(ctx, width, height, stage.backdrop, palette);

    const frozen = state.powerups.isFrozen();
    const loupeActive = state.powerups.isLoupeActive();
    const doubleInk = state.powerups.isDoubleInkActive();

    // Subtle icy or golden arena tint when a powerup is active
    if (frozen) {
      ctx.save();
      ctx.fillStyle = palette.accent;
      ctx.globalAlpha = 0.08;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else if (doubleInk) {
      ctx.save();
      ctx.fillStyle = palette.warning;
      ctx.globalAlpha = 0.06;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }

    // Draw all active words
    for (let i = 0; i < state.words.length; i++) {
      const w = state.words[i];
      if (w.state !== 'active') continue;
      const isHovered = uiState.hoveredWordId === w.id;
      const isFocused = uiState.focusedWordId === w.id;
      this._drawWord(ctx, w, palette, {
        isHovered,
        isFocused,
        loupeActive,
        frozen,
        redPenActive: uiState.redPenActive,
        nowMs: state.elapsedMs,
      });
    }

    // Draw particles & popups on top
    this.particles.draw(ctx, palette);

    // Magnifying-glass reticle on fine pointer hover (desktop)
    if (
      uiState.pointer &&
      uiState.pointer.visible &&
      !uiState.pointer.isTouch &&
      state.status === 'playing'
    ) {
      this._drawLoupeReticle(
        ctx,
        uiState.pointer.x,
        uiState.pointer.y,
        palette,
        uiState.redPenActive
      );
    }
  }

  _drawWord(ctx, w, palette, flags) {
    const phase = getWordVisualPhase(w);
    const shakeX = w.shakeMs > 0 ? Math.sin((w.shakeMs / 260) * Math.PI * 5) * 6 : 0;

    ctx.save();
    ctx.translate(w.x + shakeX, w.y);
    ctx.rotate(w.angle);
    ctx.scale(phase.scale, phase.scale);
    ctx.globalAlpha = phase.opacity;

    const hw = w.halfW;
    const hh = w.halfH;

    // Soft drop shadow
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
    this._traceBadge(ctx, w.badgeShape, -hw + 2, -hh + 3, w.width, w.height);
    ctx.fill();
    ctx.restore();

    // Badge fill (subtle surface variation for storybook crowd texture)
    ctx.fillStyle = w.colorVariant % 2 === 0 ? palette.surface1 : palette.surface2;
    this._traceBadge(ctx, w.badgeShape, -hw, -hh, w.width, w.height);
    ctx.fill();

    // Waldo-inspired red & white striped end-cap on Golden "Wordo" bonus words!
    if (w.isWordo) {
      ctx.save();
      this._traceBadge(ctx, w.badgeShape, -hw, -hh, w.width, w.height);
      ctx.clip();
      const stripeW = 8;
      for (let sx = -hw; sx < -hw + 18; sx += stripeW) {
        ctx.fillStyle = ((sx - -hw) / stripeW) % 2 === 0 ? palette.danger : '#ffffff';
        ctx.fillRect(sx, -hh, stripeW, w.height);
      }
      ctx.restore();
    }

    // Loupe Spotlight golden shimmer on valid words
    if (flags.loupeActive && w.isValid) {
      ctx.save();
      ctx.strokeStyle = palette.warning;
      ctx.lineWidth = 3;
      ctx.shadowColor = palette.warning;
      ctx.shadowBlur = 10;
      this._traceBadge(ctx, w.badgeShape, -hw - 1, -hh - 1, w.width + 2, w.height + 2);
      ctx.stroke();
      ctx.restore();
    }

    // Border & hover/focus states
    let strokeColor = palette.border;
    let lineWidth = 1.5;
    if (w.shakeMs > 0) {
      strokeColor = palette.danger;
      lineWidth = 2.5;
    } else if (flags.isFocused) {
      strokeColor = palette.brand;
      lineWidth = 3;
    } else if (flags.isHovered) {
      strokeColor = flags.redPenActive ? palette.danger : palette.brand;
      lineWidth = 2.5;
    } else if (w.isWordo) {
      strokeColor = palette.danger;
      lineWidth = 2;
    } else if (flags.frozen) {
      strokeColor = palette.accent;
      lineWidth = 1.75;
    }

    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = lineWidth;
    this._traceBadge(ctx, w.badgeShape, -hw, -hh, w.width, w.height);
    ctx.stroke();

    // Fade-warning progress bar along bottom edge
    if (phase.isWarning && Number.isFinite(w.lifetimeMs)) {
      const barW = Math.max(4, (w.width - 16) * (phase.remainingRatio / 0.25));
      ctx.fillStyle = palette.warning;
      ctx.fillRect(-barW / 2, hh - 4, barW, 2.5);
    }

    // Crisp typography
    const template = FONT_STACKS[w.fontStyle] || FONT_STACKS.sans;
    ctx.font = template.replace('{size}', String(w.fontSize));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = palette.text;
    const textOffsetX = w.isWordo ? 5 : 0;
    ctx.fillText(w.text, textOffsetX, 1);

    ctx.restore();
  }

  _traceBadge(ctx, shape, x, y, w, h) {
    ctx.beginPath();
    if (shape === 'pill') {
      ctx.roundRect(x, y, w, h, h * 0.5);
    } else if (shape === 'ticket') {
      ctx.roundRect(x, y, w, h, 4);
    } else if (shape === 'ribbon') {
      ctx.roundRect(x, y, w, h, [10, 4, 10, 4]);
    } else {
      ctx.roundRect(x, y, w, h, 8);
    }
  }

  _drawLoupeReticle(ctx, x, y, palette, redPenActive) {
    ctx.save();
    ctx.translate(x, y);
    ctx.strokeStyle = redPenActive ? palette.danger : palette.brand;
    ctx.lineWidth = 2;
    ctx.globalAlpha = 0.72;
    ctx.beginPath();
    ctx.arc(0, 0, 18, 0, Math.PI * 2);
    ctx.stroke();

    // Handle of magnifying glass
    ctx.lineWidth = 3.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(13, 13);
    ctx.lineTo(23, 23);
    ctx.stroke();
    ctx.restore();
  }
}
