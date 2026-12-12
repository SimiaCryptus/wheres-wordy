/**
 * 2D Oriented Bounding Box (OBB) physics & Separating Axis Theorem (SAT)
 * collision detection + elastic impulse resolution + rotated pointer hit-test.
 */

const MAX_OMEGA = 1.25; // rad/s cap for readability
const COMFORT_TILT_RAD = (28 * Math.PI) / 180;

/**
 * Return the 4 world-space corners of a word's OBB.
 * @param {object} w
 * @param {number} [pad=0]
 */
export function getObbCorners(w, pad = 0) {
  const cos = Math.cos(w.angle);
  const sin = Math.sin(w.angle);
  const hw = w.halfW + pad;
  const hh = w.halfH + pad;
  const ax = cos * hw;
  const ay = sin * hw;
  const bx = -sin * hh;
  const by = cos * hh;
  return [
    { x: w.x - ax - bx, y: w.y - ay - by },
    { x: w.x + ax - bx, y: w.y + ay - by },
    { x: w.x + ax + bx, y: w.y + ay + by },
    { x: w.x - ax + bx, y: w.y - ay + by },
  ];
}

/**
 * Compute world-space AABB for fast broadphase & wall clamping.
 * @param {object} w
 * @param {number} [pad=0]
 */
export function getObbAabb(w, pad = 0) {
  const cos = Math.abs(Math.cos(w.angle));
  const sin = Math.abs(Math.sin(w.angle));
  const ex = (w.halfW + pad) * cos + (w.halfH + pad) * sin;
  const ey = (w.halfW + pad) * sin + (w.halfH + pad) * cos;
  return {
    minX: w.x - ex,
    maxX: w.x + ex,
    minY: w.y - ey,
    maxY: w.y + ey,
    ex,
    ey,
  };
}

/**
 * 2D Separating Axis Theorem test between two OBBs.
 * @param {object} a
 * @param {object} b
 * @param {number} [pad=0]
 * @returns {{ collided: boolean, nx?: number, ny?: number, depth?: number, cx?: number, cy?: number }}
 */
export function testObbCollision(a, b, pad = 0) {
  // Broadphase AABB reject
  const abA = getObbAabb(a, pad);
  const abB = getObbAabb(b, pad);
  if (abA.maxX < abB.minX || abA.minX > abB.maxX || abA.maxY < abB.minY || abA.minY > abB.maxY) {
    return { collided: false };
  }

  const cornersA = getObbCorners(a, pad);
  const cornersB = getObbCorners(b, pad);

  const cosA = Math.cos(a.angle);
  const sinA = Math.sin(a.angle);
  const cosB = Math.cos(b.angle);
  const sinB = Math.sin(b.angle);

  const axes = [
    { x: cosA, y: sinA },
    { x: -sinA, y: cosA },
    { x: cosB, y: sinB },
    { x: -sinB, y: cosB },
  ];

  let minOverlap = Infinity;
  let bestAxis = null;

  for (let i = 0; i < 4; i++) {
    const axis = axes[i];
    let minA = Infinity;
    let maxA = -Infinity;
    let minB = Infinity;
    let maxB = -Infinity;

    for (let k = 0; k < 4; k++) {
      const pA = cornersA[k].x * axis.x + cornersA[k].y * axis.y;
      if (pA < minA) minA = pA;
      if (pA > maxA) maxA = pA;
      const pB = cornersB[k].x * axis.x + cornersB[k].y * axis.y;
      if (pB < minB) minB = pB;
      if (pB > maxB) maxB = pB;
    }

    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) {
      return { collided: false };
    }
    if (overlap < minOverlap) {
      minOverlap = overlap;
      bestAxis = axis;
    }
  }

  // Orient normal from A toward B
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  let nx = bestAxis.x;
  let ny = bestAxis.y;
  if (dx * nx + dy * ny < 0) {
    nx = -nx;
    ny = -ny;
  }

  return {
    collided: true,
    nx,
    ny,
    depth: minOverlap,
    cx: (a.x + b.x) * 0.5,
    cy: (a.y + b.y) * 0.5,
  };
}

/**
 * Test if a world-space point (px, py) hits a rotated word OBB.
 * Automatically applies extra touch padding when isTouch is true.
 * @param {object} w
 * @param {number} px
 * @param {number} py
 * @param {boolean} [isTouch=false]
 * @returns {boolean}
 */
export function hitTestWord(w, px, py, isTouch = false) {
  const dx = px - w.x;
  const dy = py - w.y;
  const cos = Math.cos(-w.angle);
  const sin = Math.sin(-w.angle);
  const lx = dx * cos - dy * sin;
  const ly = dx * sin + dy * cos;

  const basePad = isTouch ? 10 : 6;
  const minHalfH = isTouch ? 22 : w.halfH;
  const minHalfW = isTouch ? 28 : w.halfW;
  const effHalfW = Math.max(minHalfW, w.halfW + basePad);
  const effHalfH = Math.max(minHalfH, w.halfH + basePad);

  return Math.abs(lx) <= effHalfW && Math.abs(ly) <= effHalfH;
}

/**
 * Step physics simulation for all active words.
 * Returns an array of collision contact events `{ x, y, speed }` for SFX/VFX.
 *
 * @param {object[]} words
 * @param {number} dtSec
 * @param {{ left: number, top: number, right: number, bottom: number }} bounds
 * @param {object} opts
 * @param {boolean} [opts.collisions=false]
 * @param {boolean} [opts.windGusts=false]
 * @param {boolean} [opts.comfortTilt=true]
 * @param {number} [opts.timeSec=0]
 * @returns {Array<{ x: number, y: number, speed: number }>}
 */
export function stepPhysics(words, dtSec, bounds, opts = {}) {
  const dt = Math.min(Math.max(dtSec, 0), 0.05);
  const { collisions = false, windGusts = false, comfortTilt = true, timeSec = 0 } = opts;

  const gustAx = windGusts ? Math.sin(timeSec * 0.9) * 32 : 0;
  const gustAy = windGusts ? Math.cos(timeSec * 0.65) * 18 : 0;

  // 1. Integrate motion & clamp walls
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (w.state !== 'active') continue;

    if (windGusts) {
      w.vx += gustAx * dt;
      w.vy += gustAy * dt;
      // Gentle drag to keep gust velocities bounded
      const maxSpd = 125;
      const spd = Math.hypot(w.vx, w.vy);
      if (spd > maxSpd) {
        const s = maxSpd / spd;
        w.vx *= s;
        w.vy *= s;
      }
    }

    w.x += w.vx * dt;
    w.y += w.vy * dt;

    if (w.omega !== 0) {
      w.omega = Math.max(-MAX_OMEGA, Math.min(MAX_OMEGA, w.omega));
      w.angle += w.omega * dt;
      if (comfortTilt) {
        if (w.angle > COMFORT_TILT_RAD) {
          w.angle = COMFORT_TILT_RAD;
          w.omega = -Math.abs(w.omega) * 0.85;
        } else if (w.angle < -COMFORT_TILT_RAD) {
          w.angle = -COMFORT_TILT_RAD;
          w.omega = Math.abs(w.omega) * 0.85;
        }
      }
    }

    // Wall bounds
    const ab = getObbAabb(w, 4);
    if (ab.minX < bounds.left) {
      w.x = bounds.left + ab.ex;
      w.vx = Math.abs(w.vx) * 0.92;
    } else if (ab.maxX > bounds.right) {
      w.x = bounds.right - ab.ex;
      w.vx = -Math.abs(w.vx) * 0.92;
    }

    if (ab.minY < bounds.top) {
      w.y = bounds.top + ab.ey;
      w.vy = Math.abs(w.vy) * 0.92;
    } else if (ab.maxY > bounds.bottom) {
      w.y = bounds.bottom - ab.ey;
      w.vy = -Math.abs(w.vy) * 0.92;
    }
  }

  // 2. Pairwise OBB elastic collisions
  const contacts = [];
  if (!collisions) return contacts;

  const restitution = 0.78;
  const percent = 0.8;
  const slop = 0.5;

  for (let i = 0; i < words.length; i++) {
    const a = words[i];
    if (a.state !== 'active') continue;
    for (let j = i + 1; j < words.length; j++) {
      const b = words[j];
      if (b.state !== 'active') continue;

      const hit = testObbCollision(a, b, 2);
      if (!hit.collided) continue;

      const invMassSum = a.invMass + b.invMass;
      if (invMassSum === 0) continue;

      // Positional correction
      const corrMag = (Math.max(hit.depth - slop, 0) / invMassSum) * percent;
      a.x -= hit.nx * corrMag * a.invMass;
      a.y -= hit.ny * corrMag * a.invMass;
      b.x += hit.nx * corrMag * b.invMass;
      b.y += hit.ny * corrMag * b.invMass;

      // Relative velocity along normal
      const rvx = b.vx - a.vx;
      const rvy = b.vy - a.vy;
      const velAlongNormal = rvx * hit.nx + rvy * hit.ny;
      if (velAlongNormal > 0) continue;

      const jImp = (-(1 + restitution) * velAlongNormal) / invMassSum;
      const ix = jImp * hit.nx;
      const iy = jImp * hit.ny;

      a.vx -= ix * a.invMass;
      a.vy -= iy * a.invMass;
      b.vx += ix * b.invMass;
      b.vy += iy * b.invMass;

      // Subtle glancing spin transfer
      const tangent = -rvx * hit.ny + rvy * hit.nx;
      a.omega = Math.max(-MAX_OMEGA, Math.min(MAX_OMEGA, a.omega + tangent * 0.0025));
      b.omega = Math.max(-MAX_OMEGA, Math.min(MAX_OMEGA, b.omega - tangent * 0.0025));

      const impactSpeed = Math.abs(velAlongNormal);
      if (impactSpeed > 18) {
        contacts.push({ x: hit.cx, y: hit.cy, speed: impactSpeed });
      }
    }
  }

  return contacts;
}
