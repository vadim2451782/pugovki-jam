/**
 * Circle physics for «Банка пуговиц».
 *
 * Deliberately small: round buttons in a jar with rounded bottom corners.
 * No rotation dynamics, no joints, no broad phase — a run holds at most ~60
 * bodies, so an O(n²) solver with a few iterations is cheaper than bookkeeping.
 *
 * Units are CSS pixels and seconds. The simulation is stepped by the caller at
 * a fixed 1/120 s (see merge-rules.js), which keeps it identical on 60 Hz and
 * 120 Hz screens and lets the same code run headless in Node tests.
 */

export const PHYSICS = Object.freeze({
  gravity: 2400,
  restitution: 0.06,
  wallRestitution: 0.04,
  friction: 0.35,
  airDamping: 0.999,
  solverIterations: 4,
  positionSlop: 0.25,
  maxSpeed: 3600,
  sleepSpeed: 7,
  sleepTime: 0.18,
});

export function createWorld({
  width,
  height,
  corner = 46,
  gravity = PHYSICS.gravity,
  physics = PHYSICS,
} = {}) {
  const bodies = [];
  let nextId = 1;

  const config = { ...PHYSICS, ...physics };
  const innerWidth = Math.max(80, Number(width) || 0);
  const innerHeight = Math.max(120, Number(height) || 0);
  const cornerRadius = Math.max(0, Math.min(Number(corner) || 0, innerWidth / 2, innerHeight / 2));

  function add({ level = 0, x = innerWidth / 2, y = 0, r = 10, vx = 0, vy = 0, angle = 0 } = {}) {
    const body = {
      id: nextId,
      level,
      x,
      y,
      r,
      vx,
      vy,
      angle,
      entered: false,
      sleepFor: 0,
    };
    nextId += 1;
    bodies.push(body);
    return body;
  }

  function remove(body) {
    const index = bodies.indexOf(body);
    if (index >= 0) bodies.splice(index, 1);
  }

  function clear() {
    bodies.length = 0;
  }

  function clampSpeed(body) {
    const speed = Math.hypot(body.vx, body.vy);
    if (speed > config.maxSpeed) {
      const scale = config.maxSpeed / speed;
      body.vx *= scale;
      body.vy *= scale;
    }
  }

  /** Keep a body inside the jar: straight walls above, arcs in the corners. */
  function collideWalls(body) {
    const R = cornerRadius;
    const right = innerWidth - R;

    if (body.x < R) {
      if (body.y <= innerHeight - R) {
        if (body.x < body.r) {
          body.x = body.r;
          if (body.vx < 0) body.vx = -body.vx * config.wallRestitution;
          body.vy *= 1 - config.friction * 0.35;
        }
      } else {
        const dx = body.x - R;
        const dy = body.y - (innerHeight - R);
        const distance = Math.hypot(dx, dy) || 1e-6;
        const limit = R - body.r;
        if (distance > limit) {
          const nx = dx / distance;
          const ny = dy / distance;
          body.x = R + nx * limit;
          body.y = innerHeight - R + ny * limit;
          const vn = body.vx * nx + body.vy * ny;
          if (vn > 0) {
            body.vx -= (1 + config.wallRestitution) * vn * nx;
            body.vy -= (1 + config.wallRestitution) * vn * ny;
          }
        }
      }
      return;
    }

    if (body.x > right) {
      if (body.y <= innerHeight - R) {
        const maxX = innerWidth - body.r;
        if (body.x > maxX) {
          body.x = maxX;
          if (body.vx > 0) body.vx = -body.vx * config.wallRestitution;
          body.vy *= 1 - config.friction * 0.35;
        }
      } else {
        const dx = body.x - right;
        const dy = body.y - (innerHeight - R);
        const distance = Math.hypot(dx, dy) || 1e-6;
        const limit = R - body.r;
        if (distance > limit) {
          const nx = dx / distance;
          const ny = dy / distance;
          body.x = right + nx * limit;
          body.y = innerHeight - R + ny * limit;
          const vn = body.vx * nx + body.vy * ny;
          if (vn > 0) {
            body.vx -= (1 + config.wallRestitution) * vn * nx;
            body.vy -= (1 + config.wallRestitution) * vn * ny;
          }
        }
      }
      return;
    }

    const floor = innerHeight - body.r;
    if (body.y > floor) {
      body.y = floor;
      if (body.vy > 0) body.vy = -body.vy * config.wallRestitution;
      body.vx *= 1 - config.friction;
    }
  }

  /** Resolve one overlapping pair; returns true when they actually touched. */
  function collidePair(a, b) {
    let dx = b.x - a.x;
    let dy = b.y - a.y;
    let distance = Math.hypot(dx, dy);
    const minimum = a.r + b.r;
    if (distance >= minimum) return false;
    if (distance < 1e-6) {
      dx = 1;
      dy = 0;
      distance = 1e-6;
    }
    const nx = dx / distance;
    const ny = dy / distance;
    const overlap = minimum - distance;

    const massA = a.r * a.r;
    const massB = b.r * b.r;
    const total = massA + massB;
    const pushA = (overlap * (massB / total));
    const pushB = (overlap * (massA / total));
    a.x -= nx * pushA;
    a.y -= ny * pushA;
    b.x += nx * pushB;
    b.y += ny * pushB;

    const rvx = b.vx - a.vx;
    const rvy = b.vy - a.vy;
    const vn = rvx * nx + rvy * ny;
    if (vn < 0) {
      const impulse = (-(1 + config.restitution) * vn) / (1 / massA + 1 / massB);
      a.vx -= (impulse * nx) / massA;
      a.vy -= (impulse * ny) / massA;
      b.vx += (impulse * nx) / massB;
      b.vy += (impulse * ny) / massB;

      // Tangential friction, so a pile settles instead of sliding forever.
      const tx = -ny;
      const ty = nx;
      const vt = rvx * tx + rvy * ty;
      const frictionImpulse = Math.max(-Math.abs(impulse) * config.friction, Math.min(Math.abs(impulse) * config.friction, vt / (1 / massA + 1 / massB)));
      a.vx += (frictionImpulse * tx) / massA;
      a.vy += (frictionImpulse * ty) / massA;
      b.vx -= (frictionImpulse * tx) / massB;
      b.vy -= (frictionImpulse * ty) / massB;
    }
    return true;
  }

  /** One fixed step. `dt` is expected to be the fixed value, not frame time. */
  function step(dt) {
    const h = Math.max(1 / 1000, Math.min(0.05, Number(dt) || 0));

    for (const body of bodies) {
      body.vy += gravity * h;
      body.vx *= config.airDamping;
      body.vy *= config.airDamping;
      clampSpeed(body);
      body.x += body.vx * h;
      body.y += body.vy * h;
      collideWalls(body);
    }

    // Broad phase: sort along x once per step and only touch neighbours whose
    // centre is closer than twice the biggest radius. With ~50 buttons this
    // turns ~1200 pair checks per iteration into a few dozen.
    const order = bodies.slice().sort((a, b) => a.x - b.x);
    let biggest = 0;
    for (const body of bodies) if (body.r > biggest) biggest = body.r;
    const cutoff = biggest * 2;

    for (let iteration = 0; iteration < config.solverIterations; iteration += 1) {
      for (let i = 0; i < order.length; i += 1) {
        const a = order[i];
        for (let j = i + 1; j < order.length; j += 1) {
          const b = order[j];
          if (b.x - a.x > cutoff) break;
          collidePair(a, b);
        }
      }
      for (const body of bodies) collideWalls(body);
    }

    // Light sleep: zero out the residual jitter of a settled pile so buttons
    // do not vibrate, but wake them up as soon as something pushes them.
    for (const body of bodies) {
      const speed = Math.hypot(body.vx, body.vy);
      if (speed < config.sleepSpeed) {
        body.sleepFor += h;
        if (body.sleepFor > config.sleepTime) {
          body.vx = 0;
          body.vy = 0;
        }
      } else {
        body.sleepFor = 0;
      }
    }
  }

  return {
    bodies,
    add,
    remove,
    clear,
    step,
    config,
    width: innerWidth,
    height: innerHeight,
    corner: cornerRadius,
  };
}
