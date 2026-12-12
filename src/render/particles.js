/**
 * Particle & Floating Feedback VFX system (ink stamps, confetti, score popups,
 * misspelling correction tags, collision sparks).
 */

export class ParticleSystem {
  constructor() {
    /** @type {object[]} */
    this.particles = [];
    /** @type {object[]} */
    this.popups = [];
    /** @type {object[]} */
    this.rings = [];
    this.reducedMotion = false;
  }

  clear() {
    this.particles = [];
    this.popups = [];
    this.rings = [];
  }

  spawnStampBurst(x, y, color, count = 14) {
    this.rings.push({ x, y, r: 10, maxR: 54, life: 0, maxLife: 380, color });
    if (this.reducedMotion) return;
    for (let i = 0; i < count; i++) {
      const a = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.3;
      const spd = 65 + Math.random() * 145;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 30,
        size: 3 + Math.random() * 4,
        life: 0,
        maxLife: 420 + Math.random() * 240,
        color,
        gravity: 210,
      });
    }
  }

  spawnCollisionSpark(x, y, color) {
    if (this.reducedMotion) return;
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * Math.PI * 2;
      const spd = 30 + Math.random() * 65;
      this.particles.push({
        x,
        y,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd,
        size: 2 + Math.random() * 2,
        life: 0,
        maxLife: 220 + Math.random() * 120,
        color,
        gravity: 40,
      });
    }
  }

  spawnPopup(x, y, text, color, opts = {}) {
    this.popups.push({
      x,
      y,
      text,
      subtext: opts.subtext || null,
      color,
      bg: opts.bg || null,
      size: opts.size || 18,
      life: 0,
      maxLife: opts.maxLife || 1150,
      vy: opts.vy ?? -38,
    });
  }

  step(dtMs) {
    const dt = dtMs / 1000;
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life += dtMs;
      if (p.life >= p.maxLife) {
        this.particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.life += dtMs;
      if (r.life >= r.maxLife) this.rings.splice(i, 1);
    }

    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pop = this.popups[i];
      pop.life += dtMs;
      if (pop.life >= pop.maxLife) {
        this.popups.splice(i, 1);
        continue;
      }
      pop.y += pop.vy * dt;
    }
  }

  draw(ctx, palette) {
    // Rings
    for (const r of this.rings) {
      const t = r.life / r.maxLife;
      const radius = r.r + (r.maxR - r.r) * (1 - Math.pow(1 - t, 3));
      ctx.save();
      ctx.globalAlpha = (1 - t) * 0.75;
      ctx.strokeStyle = r.color;
      ctx.lineWidth = 3 * (1 - t * 0.5);
      ctx.beginPath();
      ctx.arc(r.x, r.y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Particles
    for (const p of this.particles) {
      const t = p.life / p.maxLife;
      ctx.save();
      ctx.globalAlpha = 1 - t;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (1 - t * 0.4), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // Popups & correction tags
    for (const pop of this.popups) {
      const t = pop.life / pop.maxLife;
      const alpha = t < 0.7 ? 1 : Math.max(0, 1 - (t - 0.7) / 0.3);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `800 ${pop.size}px system-ui, -apple-system, sans-serif`;

      if (pop.bg) {
        const w =
          Math.max(
            ctx.measureText(pop.text).width,
            pop.subtext ? ctx.measureText(pop.subtext).width * 0.8 : 0
          ) + 22;
        const h = pop.subtext ? 44 : 28;
        ctx.fillStyle = pop.bg;
        ctx.strokeStyle = pop.color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(pop.x - w / 2, pop.y - h / 2, w, h, 8);
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, pop.x, pop.subtext ? pop.y - 8 : pop.y);

      if (pop.subtext) {
        ctx.font = `600 12px system-ui, -apple-system, sans-serif`;
        ctx.fillStyle = palette.text;
        ctx.fillText(pop.subtext, pop.x, pop.y + 11);
      }
      ctx.restore();
    }
  }
}
