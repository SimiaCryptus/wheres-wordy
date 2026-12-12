/**
 * Offscreen-cached procedural "Where's Waldo" storybook crowd backdrop renderer.
 * Draws subtle, low-contrast illustrated scenery per stage using ThemeCAD tokens
 * so it enriches atmosphere without reducing word legibility.
 */

export class BackdropRenderer {
  constructor() {
    this.cacheCanvas = null;
    this.cacheKey = '';
  }

  /**
   * Draw the cached backdrop onto ctx.
   * @param {CanvasRenderingContext2D} ctx
   * @param {number} width
   * @param {number} height
   * @param {string} backdropType
   * @param {object} palette
   */
  draw(ctx, width, height, backdropType, palette) {
    const key = `${Math.round(width)}x${Math.round(height)}:${backdropType}:${palette.canvas}:${palette.border}`;
    if (!this.cacheCanvas || this.cacheKey !== key) {
      this._rebuild(
        Math.max(1, Math.round(width)),
        Math.max(1, Math.round(height)),
        backdropType,
        palette
      );
      this.cacheKey = key;
    }
    ctx.drawImage(this.cacheCanvas, 0, 0, width, height);
  }

  _rebuild(w, h, type, palette) {
    const off = document.createElement('canvas');
    off.width = w;
    off.height = h;
    const g = off.getContext('2d');

    // Base canvas fill
    g.fillStyle = palette.canvas;
    g.fillRect(0, 0, w, h);

    // Subtle radial paper vignette
    const grad = g.createRadialGradient(
      w * 0.5,
      h * 0.45,
      Math.min(w, h) * 0.1,
      w * 0.5,
      h * 0.5,
      Math.max(w, h) * 0.72
    );
    grad.addColorStop(0, palette.surface1);
    grad.addColorStop(1, palette.canvas);
    g.globalAlpha = 0.42;
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);

    // Storybook page margin frame
    g.globalAlpha = 0.14;
    g.strokeStyle = palette.border;
    g.lineWidth = 2;
    g.strokeRect(10, 10, w - 20, h - 20);

    // Stage-themed faint crowd scenery
    g.globalAlpha = 0.085;
    g.strokeStyle = palette.text;
    g.fillStyle = palette.text;
    g.lineWidth = 1.5;

    if (type === 'library') {
      // Bookshelves & tiny book spines
      const rows = Math.max(3, Math.floor(h / 120));
      for (let r = 1; r <= rows; r++) {
        const y = (h / (rows + 1)) * r;
        g.beginPath();
        g.moveTo(24, y);
        g.lineTo(w - 24, y);
        g.stroke();
        for (let x = 36; x < w - 50; x += 28) {
          const bh = 22 + ((x * 7 + r * 13) % 24);
          g.strokeRect(x, y - bh, 14, bh);
        }
      }
    } else if (type === 'street' || type === 'newsroom') {
      // Newspaper columns & streetlamp arches
      const cols = Math.max(3, Math.floor(w / 220));
      const colW = (w - 60) / cols;
      for (let c = 0; c < cols; c++) {
        const x = 30 + c * colW;
        g.strokeRect(x + 8, 28, colW - 16, h - 56);
        for (let y = 54; y < h - 42; y += 22) {
          g.beginPath();
          g.moveTo(x + 18, y);
          g.lineTo(x + colW - 26, y);
          g.stroke();
        }
      }
    } else if (type === 'carnival') {
      // Bunting flags & striped tent arcs
      for (let row = 0; row < 3; row++) {
        const yBase = 48 + row * (h * 0.34);
        g.beginPath();
        g.moveTo(16, yBase);
        g.quadraticCurveTo(w * 0.5, yBase + 46, w - 16, yBase);
        g.stroke();
        for (let x = 40; x < w - 40; x += 52) {
          g.beginPath();
          g.moveTo(x, yBase + 14);
          g.lineTo(x + 16, yBase + 40);
          g.lineTo(x + 32, yBase + 14);
          g.closePath();
          g.stroke();
        }
      }
    } else if (type === 'printshop') {
      // Clockwork gears & drafting grid
      const step = 44;
      for (let x = step; x < w; x += step) {
        g.beginPath();
        g.moveTo(x, 16);
        g.lineTo(x, h - 16);
        g.stroke();
      }
      for (let y = step; y < h; y += step) {
        g.beginPath();
        g.moveTo(16, y);
        g.lineTo(w - 16, y);
        g.stroke();
      }
      for (let i = 0; i < 6; i++) {
        const cx = ((i * 197 + 90) % Math.max(120, w - 100)) + 50;
        const cy = ((i * 131 + 80) % Math.max(120, h - 100)) + 50;
        g.beginPath();
        g.arc(cx, cy, 34 + (i % 3) * 14, 0, Math.PI * 2);
        g.stroke();
      }
    } else {
      // Cosmos / Typo Tornado concentric swirl rings & stars
      const cx = w * 0.5;
      const cy = h * 0.5;
      for (let r = 70; r < Math.max(w, h) * 0.65; r += 75) {
        g.beginPath();
        g.arc(cx, cy, r, 0, Math.PI * 2);
        g.stroke();
      }
    }

    this.cacheCanvas = off;
  }
}
