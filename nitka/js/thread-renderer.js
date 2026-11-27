/**
 * Canvas renderer for «Нитка».
 *
 * Three layers, all procedural:
 *   1. linen fabric — cached into an offscreen canvas once per resize;
 *   2. glossy buttons — pre-rendered sprites keyed by colour and radius;
 *   3. the thread — shadow, body, highlight and a fine twist, with a small
 *      sag between stitches, plus sparks, rings and the live drag.
 *
 * No images, no fonts inside the canvas, no network.
 */
import { computeLayout } from './thread-layout.js';

const INK = '#1F2742';
const CREAM = '#FFFDF7';

function shade(hex, amount) {
  const value = String(hex || '#000000').replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const num = Number.parseInt(full, 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  const target = amount >= 0 ? 255 : 0;
  const ratio = Math.min(1, Math.abs(amount));
  const mix = (channel) => Math.round(channel + (target - channel) * ratio);
  return `rgb(${mix(r)}, ${mix(g)}, ${mix(b)})`;
}

function paintButton(ctx, radius, color) {
  const r = radius;
  const holeR = Math.max(1.5, r * 0.14);
  const holeX = r * 0.28;

  const shadow = ctx.createRadialGradient(0, r * 0.28, r * 0.2, 0, r * 0.28, r * 1.1);
  shadow.addColorStop(0, 'rgba(31, 39, 66, 0.32)');
  shadow.addColorStop(0.65, 'rgba(31, 39, 66, 0.1)');
  shadow.addColorStop(1, 'rgba(31, 39, 66, 0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.3, r * 1.08, r * 0.74, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = shade(color, -0.44);
  ctx.fill();

  const face = ctx.createRadialGradient(-r * 0.36, -r * 0.42, r * 0.06, 0, 0, r * 1.2);
  face.addColorStop(0, shade(color, 0.52));
  face.addColorStop(0.4, shade(color, 0.18));
  face.addColorStop(0.8, color);
  face.addColorStop(1, shade(color, -0.22));
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.93, 0, Math.PI * 2);
  ctx.fillStyle = face;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, 0, r * 0.78, Math.PI * 1.02, Math.PI * 1.86);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.66)';
  ctx.lineWidth = Math.max(1, r * 0.05);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.8, Math.PI * 0.04, Math.PI * 0.82);
  ctx.strokeStyle = 'rgba(31, 39, 66, 0.13)';
  ctx.stroke();

  for (const sign of [-1, 1]) {
    const hx = holeX * sign;
    const hole = ctx.createRadialGradient(hx, 0, holeR * 0.12, hx, 0, holeR);
    hole.addColorStop(0, 'rgba(22, 26, 42, 0.95)');
    hole.addColorStop(0.72, 'rgba(22, 26, 42, 0.8)');
    hole.addColorStop(1, 'rgba(255, 255, 255, 0.4)');
    ctx.beginPath();
    ctx.arc(hx, 0, holeR, 0, Math.PI * 2);
    ctx.fillStyle = hole;
    ctx.fill();
  }

  ctx.save();
  ctx.rotate(-0.4);
  const gloss = ctx.createLinearGradient(0, -r * 0.86, 0, -r * 0.1);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0)');
  gloss.addColorStop(0.5, 'rgba(255, 255, 255, 0.6)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.beginPath();
  ctx.ellipse(-r * 0.1, -r * 0.52, r * 0.44, r * 0.19, 0, 0, Math.PI * 2);
  ctx.fillStyle = gloss;
  ctx.fill();
  ctx.restore();
}

export class ThreadRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.dpr = 1;
    this.layout = computeLayout(360, 600);
    this.level = null;
    this.background = null;
    this.sprites = new Map();
    this.particles = [];
    this.rings = [];
    this.solvedAt = 0;
    this.levelStart = 0;
    this.solvedPoint = null;
  }

  resize(stageWidth, stageHeight, dpr = 1) {
    this.dpr = Math.max(1, Math.min(3, Number(dpr) || 1));
    this.layout = computeLayout(stageWidth, stageHeight);
    this.canvas.width = Math.round(this.layout.width * this.dpr);
    this.canvas.height = Math.round(this.layout.height * this.dpr);
    this.canvas.style.width = `${Math.round(this.layout.width)}px`;
    this.canvas.style.height = `${Math.round(this.layout.height)}px`;
    this.background = this.paintBackground();
    this.sprites.clear();
  }

  setLevel(level, now = 0) {
    this.level = level;
    this.particles.length = 0;
    this.rings.length = 0;
    this.solvedAt = 0;
    this.levelStart = now;
    this.solvedPoint = null;
  }

  paintBackground() {
    const { width, height } = this.layout;
    const dpr = this.dpr;
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    const ctx = canvas.getContext('2d');
    ctx.scale(dpr, dpr);

    const base = ctx.createLinearGradient(0, 0, width * 0.4, height);
    base.addColorStop(0, '#FFFDF7');
    base.addColorStop(0.5, '#FFF8EC');
    base.addColorStop(1, '#F8EDDC');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, width, height);

    const light = ctx.createRadialGradient(width * 0.32, height * 0.18, 10, width * 0.32, height * 0.18, Math.max(width, height));
    light.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    light.addColorStop(0.55, 'rgba(255, 255, 255, 0.2)');
    light.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = light;
    ctx.fillRect(0, 0, width, height);

    // Linen: irregular warp and weft dashes, never a regular grid.
    ctx.lineWidth = 1;
    for (let x = 0; x < width; x += 6) {
      const offset = Math.random() * 40;
      ctx.strokeStyle = 'rgba(31, 39, 66, 0.022)';
      for (let y = -offset; y < height; y += 18 + Math.random() * 12) {
        const length = 9 + Math.random() * 16;
        ctx.beginPath();
        ctx.moveTo(x + 0.5, y);
        ctx.lineTo(x + 0.5, y + length);
        ctx.stroke();
      }
    }
    for (let y = 0; y < height; y += 6) {
      const offset = Math.random() * 40;
      ctx.strokeStyle = 'rgba(31, 39, 66, 0.018)';
      for (let x = -offset; x < width; x += 16 + Math.random() * 12) {
        const length = 8 + Math.random() * 14;
        ctx.beginPath();
        ctx.moveTo(x, y + 0.5);
        ctx.lineTo(x + length, y + 0.5);
        ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    for (let i = 0; i < Math.round(width * height * 0.002); i += 1) {
      const x = Math.random() * width;
      const y = Math.random() * height;
      ctx.fillRect(x, y, 1.6, 1.1);
    }
    ctx.fillStyle = 'rgba(31, 39, 66, 0.02)';
    for (let i = 0; i < Math.round(width * height * 0.0012); i += 1) {
      ctx.fillRect(Math.random() * width, Math.random() * height, 1.2, 1.2);
    }

    const vignette = ctx.createRadialGradient(width / 2, height / 2, Math.min(width, height) * 0.35, width / 2, height / 2, Math.max(width, height) * 0.78);
    vignette.addColorStop(0, 'rgba(31, 39, 66, 0)');
    vignette.addColorStop(1, 'rgba(31, 39, 66, 0.1)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    return canvas;
  }

  spriteFor(color, radius) {
    const key = `${color}:${radius.toFixed(2)}:${this.dpr}`;
    const cached = this.sprites.get(key);
    if (cached) return cached;
    const scale = this.dpr;
    const padding = 1.24;
    const world = radius * 2 * padding;
    const pixels = Math.max(20, Math.ceil(world * scale));
    const canvas = document.createElement('canvas');
    canvas.width = pixels;
    canvas.height = pixels;
    const ctx = canvas.getContext('2d');
    const factor = pixels / world;
    ctx.translate(pixels / 2, pixels / 2);
    ctx.scale(factor, factor);
    paintButton(ctx, radius, color);
    const sprite = { canvas, world };
    this.sprites.set(key, sprite);
    return sprite;
  }

  addSpark(x, y, color, count = 6, speed = 110) {
    for (let i = 0; i < count; i += 1) {
      const angle = Math.random() * Math.PI * 2;
      const v = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * v,
        vy: Math.sin(angle) * v - 30,
        life: 0.35 + Math.random() * 0.4,
        maxLife: 0.75,
        size: 1.4 + Math.random() * 2.2,
        color,
      });
    }
  }

  addRing(x, y, color, from, to, life = 0.5) {
    this.rings.push({ x, y, color, from, to, life, maxLife: life });
  }

  markSolved(now) {
    this.solvedAt = now;
  }

  update(dt) {
    const step = Math.max(0, Math.min(0.05, dt));
    for (const particle of this.particles) {
      particle.life -= step;
      particle.vy += 420 * step;
      particle.x += particle.vx * step;
      particle.y += particle.vy * step;
      particle.vx *= 0.985;
    }
    this.particles = this.particles.filter((p) => p.life > 0);
    for (const ring of this.rings) ring.life -= step;
    this.rings = this.rings.filter((ring) => ring.life > 0);
  }

  /** Draw the thread between two stitches with a slight sag. */
  threadPath(ctx, from, to, sag, lift = 0) {
    const mx = (from.x + to.x) / 2;
    const my = (from.y + to.y) / 2;
    const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
    // Perpendicular, then biased downwards so it reads as a hanging thread.
    const nx = -(to.y - from.y) / length;
    const ny = (to.x - from.x) / length;
    const bias = ny >= 0 ? 1 : -1;
    const controlX = mx + nx * sag * bias * 0.25;
    const controlY = my + Math.abs(ny) * sag * 1.1 + sag * 0.35 - lift;
    ctx.moveTo(from.x, from.y);
    ctx.quadraticCurveTo(controlX, controlY, to.x, to.y);
    return { controlX, controlY };
  }

  drawThread(points, path, color, width, sagScale, glow = 0) {
    if (path.length < 2) return;
    const { ctx } = this;
    const segments = [];
    for (let i = 0; i < path.length - 1; i += 1) {
      const from = points[path[i]];
      const to = points[path[i + 1]];
      const length = Math.hypot(to.x - from.x, to.y - from.y);
      segments.push({ from, to, sag: Math.min(14, length * 0.1) * sagScale, length });
    }
    if (!segments.length) return;

    // Shadow under the thread.
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(31, 39, 66, 0.22)';
    ctx.lineWidth = width + 1.4;
    ctx.translate(0, 2.6);
    ctx.beginPath();
    for (const segment of segments) this.threadPath(ctx, segment.from, segment.to, segment.sag);
    ctx.stroke();
    ctx.restore();

    // Cord: a darker core with the coloured thread over it.
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = shade(color, -0.35);
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const segment of segments) this.threadPath(ctx, segment.from, segment.to, segment.sag);
    ctx.stroke();

    ctx.strokeStyle = color;
    ctx.lineWidth = width * 0.74;
    if (glow > 0) {
      ctx.shadowColor = color;
      ctx.shadowBlur = glow;
    }
    ctx.beginPath();
    for (const segment of segments) this.threadPath(ctx, segment.from, segment.to, segment.sag);
    ctx.stroke();
    ctx.restore();

    // Sheen along the upper edge.
    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
    ctx.lineWidth = Math.max(1, width * 0.26);
    ctx.beginPath();
    for (const segment of segments) this.threadPath(ctx, segment.from, segment.to, segment.sag, width * 0.2);
    ctx.stroke();
    ctx.restore();

    // Twist marks: short ticks along each segment give the thread a spun look.
    ctx.save();
    ctx.strokeStyle = shade(color, 0.4);
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = Math.max(0.8, width * 0.2);
    for (const segment of segments) {
      const steps = Math.min(30, Math.max(2, Math.round(segment.length / 9)));
      for (let i = 1; i < steps; i += 1) {
        const t = i / steps;
        const x = segment.from.x + (segment.to.x - segment.from.x) * t;
        const y = segment.from.y + (segment.to.y - segment.from.y) * t + Math.sin(t * Math.PI) * segment.sag * 0.35;
        const angle = Math.atan2(segment.to.y - segment.from.y, segment.to.x - segment.from.x) + Math.PI / 2.6;
        ctx.beginPath();
        ctx.moveTo(x - Math.cos(angle) * width * 0.4, y - Math.sin(angle) * width * 0.4);
        ctx.lineTo(x + Math.cos(angle) * width * 0.4, y + Math.sin(angle) * width * 0.4);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  drawButtons(puzzle, visitedSet, hover, hint, now, pathChangedAt) {
    const { ctx } = this;
    const { points } = puzzle;
    const lastIndex = puzzle.path.length ? puzzle.path[puzzle.path.length - 1] : -1;
    for (let i = 0; i < points.length; i += 1) {
      const screen = this.layout.toScreen(points[i]);
      const color = this.level.palette[i % this.level.palette.length];
      const sprite = this.spriteFor(color, this.layout.radius);
      const size = sprite.world;
      const visited = visitedSet.has(i);
      const isLast = lastIndex === i;

      ctx.save();
      ctx.translate(screen.x, screen.y);
      if (i === lastIndex) {
        // Just-sewn button settles with a small pop.
        const age = now - pathChangedAt;
        const pop = age >= 0 && age < 260 ? 1 + 0.1 * Math.sin((age / 260) * Math.PI) : 1;
        ctx.scale(pop, pop);
      }
      ctx.drawImage(sprite.canvas, -size / 2, -size / 2, size, size);
      ctx.restore();

      if (visited) {
        // The thread runs through the holes of a sewn button: a short cream
        // stitch plus a dashed seam around the rim.
        const r = this.layout.radius;
        const holeX = r * 0.28;
        ctx.save();
        ctx.translate(screen.x, screen.y);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(-holeX, -r * 0.02);
        ctx.quadraticCurveTo(0, r * 0.1, holeX, -r * 0.02);
        ctx.strokeStyle = 'rgba(31, 39, 66, 0.18)';
        ctx.lineWidth = Math.max(1.6, r * 0.15);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(-holeX, -r * 0.06);
        ctx.quadraticCurveTo(0, r * 0.06, holeX, -r * 0.06);
        ctx.strokeStyle = 'rgba(255, 253, 247, 0.95)';
        ctx.lineWidth = Math.max(1.2, r * 0.1);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.82, 0, Math.PI * 2);
        ctx.setLineDash([3, 4]);
        ctx.lineDashOffset = -(now / 90) % 7;
        ctx.strokeStyle = 'rgba(255, 253, 247, 0.72)';
        ctx.lineWidth = Math.max(1, r * 0.07);
        ctx.stroke();
        ctx.restore();
      }

      if (isLast && !puzzle.solved) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 260);
        ctx.save();
        ctx.translate(screen.x, screen.y);
        ctx.beginPath();
        ctx.arc(0, 0, this.layout.radius * (1.22 + pulse * 0.12), 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(98, 96, 198, ${0.28 + pulse * 0.3})`;
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
      }

      if (hover === i || hint === i) {
        const pulse = 0.5 + 0.5 * Math.sin(now / 180);
        ctx.save();
        ctx.translate(screen.x, screen.y);
        ctx.beginPath();
        ctx.arc(0, 0, this.layout.radius * (1.34 + pulse * 0.16), 0, Math.PI * 2);
        ctx.strokeStyle = hover === i ? 'rgba(254, 215, 140, 0.95)' : `rgba(232, 98, 62, ${0.45 + pulse * 0.4})`;
        ctx.lineWidth = hover === i ? 3 : 2.4;
        ctx.stroke();
        ctx.restore();
      }
    }
  }

  draw(state) {
    const { ctx } = this;
    const { now, puzzle, live, hover, hint, deadEnd } = state;
    const { width, height } = this.layout;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.background) ctx.drawImage(this.background, 0, 0, width, height);

    if (!this.level) return;
    const points = puzzle.points.map(([x, y]) => this.layout.toScreen([x, y]));
    const solvedAge = puzzle.solved ? now - this.solvedAt : 0;
    const sagScale = puzzle.solved ? Math.max(0, 1 - solvedAge / 420) : 1;
    const visited = new Set(puzzle.path);

    const widthPx = Math.max(3.5, this.layout.radius * 0.3);
    const threadColor = deadEnd ? '#C2553B' : this.level.thread;

    // The thread goes under the buttons: it enters one hole and leaves the
    // other, so a sewn button visibly sits on top of its own stitch.
    this.drawThread(points, puzzle.path, threadColor, widthPx, sagScale, puzzle.solved ? 10 : 0);
    this.drawButtons(puzzle, visited, hover, hint, now, state.pathChangedAt ?? 0);

    // Live drag: a dashed thread to the finger, snapped to a candidate.
    if (live && puzzle.path.length > 0 && !puzzle.solved) {
      const from = points[puzzle.path[puzzle.path.length - 1]];
      const target = hover !== null && hover !== undefined ? points[hover] : live;
      ctx.save();
      ctx.setLineDash([6, 7]);
      ctx.lineDashOffset = -(now / 22) % 13;
      ctx.lineCap = 'round';
      ctx.strokeStyle = deadEnd ? 'rgba(194, 85, 59, 0.5)' : 'rgba(31, 39, 66, 0.42)';
      ctx.lineWidth = Math.max(2, widthPx * 0.72);
      ctx.beginPath();
      this.threadPath(ctx, from, target, 4);
      ctx.stroke();
      ctx.restore();

      if (hover === null || hover === undefined) {
        ctx.beginPath();
        ctx.arc(live.x, live.y, Math.max(3, widthPx * 0.8), 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(232, 98, 62, 0.75)';
        ctx.fill();
      }
    }

    // Sparks and rings.
    for (const particle of this.particles) {
      const alpha = Math.max(0, Math.min(1, particle.life / particle.maxLife));
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fillStyle = particle.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const ring of this.rings) {
      const progress = 1 - ring.life / ring.maxLife;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, ring.from + (ring.to - ring.from) * progress, 0, Math.PI * 2);
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = Math.max(0, 1 - progress) * 0.6;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // A soft glow over the finished figure, then it fades out.
    if (puzzle.solved && solvedAge < 900) {
      const fade = 1 - solvedAge / 900;
      ctx.save();
      ctx.globalAlpha = Math.max(0, fade) * 0.55;
      const cx = points.reduce((sum, p) => sum + p.x, 0) / points.length;
      const cy = points.reduce((sum, p) => sum + p.y, 0) / points.length;
      const radius = this.layout.size * 0.62;
      const glow = ctx.createRadialGradient(cx, cy, radius * 0.1, cx, cy, radius);
      glow.addColorStop(0, 'rgba(254, 215, 140, 0.55)');
      glow.addColorStop(1, 'rgba(254, 215, 140, 0)');
      ctx.fillStyle = glow;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }
}

export { INK, CREAM };
