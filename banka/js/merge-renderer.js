/**
 * Canvas renderer for «Банка пуговиц».
 *
 * Everything is drawn procedurally — no images, no fonts inside the canvas, no
 * network. Each button level is pre-rendered once into an offscreen sprite and
 * then blitted, which keeps the frame cheap even with a full jar.
 *
 * Drawing happens in world units (0…330 × 0…430, see merge-layout.js); the
 * canvas transform applies the uniform fit scale and the device pixel ratio.
 */
import { LEVELS, MAX_LEVEL } from './merge-levels.js';
import { WORLD, computeView } from './merge-layout.js';

const INK = '#1F2742';
const CREAM = '#FFFDF7';
const CORAL = '#E8623E';

/** Mix a hex colour towards white (amount > 0) or black (amount < 0). */
export function shade(hex, amount) {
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

function roundRectPath(ctx, x, y, width, height, radiusTop, radiusBottom) {
  const rt = Math.max(0, Math.min(radiusTop, Math.min(width, height) / 2));
  const rb = Math.max(0, Math.min(radiusBottom, Math.min(width, height) / 2));
  ctx.beginPath();
  ctx.moveTo(x + rt, y);
  ctx.lineTo(x + width - rt, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + rt);
  ctx.lineTo(x + width, y + height - rb);
  ctx.quadraticCurveTo(x + width, y + height, x + width - rb, y + height);
  ctx.lineTo(x + rb, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - rb);
  ctx.lineTo(x, y + rt);
  ctx.quadraticCurveTo(x, y, x + rt, y);
  ctx.closePath();
}

/** One glossy button, drawn at sprite-local coordinates around (0, 0). */
function paintButton(ctx, radius, color, level) {
  const r = radius;
  const holeX = r * 0.31;
  const holeY = -r * 0.01;
  const holeR = Math.max(1.6, r * 0.145);

  // Contact shadow.
  const shadow = ctx.createRadialGradient(0, r * 0.22, r * 0.2, 0, r * 0.22, r * 1.05);
  shadow.addColorStop(0, 'rgba(31, 39, 66, 0.28)');
  shadow.addColorStop(0.7, 'rgba(31, 39, 66, 0.1)');
  shadow.addColorStop(1, 'rgba(31, 39, 66, 0)');
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(0, r * 0.24, r * 1.06, r * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  // Dark rim (the "edge" of the button).
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = shade(color, -0.42);
  ctx.fill();

  // Face.
  const face = ctx.createRadialGradient(-r * 0.34, -r * 0.4, r * 0.08, 0, 0, r * 1.18);
  face.addColorStop(0, shade(color, 0.5));
  face.addColorStop(0.42, shade(color, 0.16));
  face.addColorStop(0.78, color);
  face.addColorStop(1, shade(color, -0.2));
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.94, 0, Math.PI * 2);
  ctx.fillStyle = face;
  ctx.fill();

  // Inner bevel: light on the top-left, subtle dark on the bottom-right.
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.79, Math.PI * 1.02, Math.PI * 1.86);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.lineWidth = Math.max(1, r * 0.055);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.8, Math.PI * 0.06, Math.PI * 0.8);
  ctx.strokeStyle = 'rgba(31, 39, 66, 0.14)';
  ctx.stroke();

  // Sewing holes.
  for (const sign of [-1, 1]) {
    const hx = holeX * sign;
    const hole = ctx.createRadialGradient(hx, holeY, holeR * 0.1, hx, holeY, holeR);
    hole.addColorStop(0, 'rgba(20, 24, 40, 0.92)');
    hole.addColorStop(0.75, 'rgba(20, 24, 40, 0.78)');
    hole.addColorStop(1, 'rgba(255, 255, 255, 0.35)');
    ctx.beginPath();
    ctx.arc(hx, holeY, holeR, 0, Math.PI * 2);
    ctx.fillStyle = hole;
    ctx.fill();
  }

  // Thread through the holes, sagging a little.
  const thread = r * 0.1;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-holeX, holeY - holeR * 0.15);
  ctx.quadraticCurveTo(0, holeY + holeR * 1.5, holeX, holeY - holeR * 0.15);
  ctx.strokeStyle = 'rgba(31, 39, 66, 0.18)';
  ctx.lineWidth = thread * 1.35;
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-holeX, holeY - holeR * 0.35);
  ctx.quadraticCurveTo(0, holeY + holeR * 1.2, holeX, holeY - holeR * 0.35);
  ctx.strokeStyle = 'rgba(255, 253, 247, 0.92)';
  ctx.lineWidth = thread;
  ctx.stroke();

  // Glass-like top highlight.
  ctx.save();
  ctx.rotate(-0.42);
  const gloss = ctx.createLinearGradient(0, -r * 0.85, 0, -r * 0.12);
  gloss.addColorStop(0, 'rgba(255, 255, 255, 0.0)');
  gloss.addColorStop(0.45, 'rgba(255, 255, 255, 0.55)');
  gloss.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.beginPath();
  ctx.ellipse(-r * 0.12, -r * 0.5, r * 0.44, r * 0.2, 0, 0, Math.PI * 2);
  ctx.fillStyle = gloss;
  ctx.fill();
  ctx.restore();

  // The golden button gets a stitched star so the top of the chain reads
  // differently from the plain navy one below it.
  if (level >= MAX_LEVEL) {
    ctx.save();
    ctx.translate(0, r * 0.02);
    ctx.beginPath();
    for (let i = 0; i < 10; i += 1) {
      const angle = (Math.PI / 5) * i - Math.PI / 2;
      const length = i % 2 === 0 ? r * 0.52 : r * 0.22;
      const px = Math.cos(angle) * length;
      const py = Math.sin(angle) * length;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = 'rgba(255, 253, 247, 0.9)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(150, 104, 20, 0.45)';
    ctx.lineWidth = Math.max(1, r * 0.03);
    ctx.stroke();
    ctx.restore();
  }
}

export class MergeRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.sprites = new Map();
    this.particles = [];
    this.rings = [];
    this.popups = [];
    this.scale = 1;
    this.dpr = 1;
    this.view = computeView(360, 600);
    this.spritePadding = 1.22;
  }

  resize(stageWidth, stageHeight, dpr = 1) {
    const width = Math.max(120, Math.round(stageWidth));
    const height = Math.max(160, Math.round(stageHeight));
    this.dpr = Math.max(1, Math.min(3, Number(dpr) || 1));
    this.canvas.width = Math.round(width * this.dpr);
    this.canvas.height = Math.round(height * this.dpr);
    this.canvas.style.width = `${width}px`;
    this.canvas.style.height = `${height}px`;
    this.view = computeView(width, height);
    this.scale = this.view.scale;
    this.sprites.clear();
  }

  spriteFor(level) {
    const clamped = Math.max(0, Math.min(MAX_LEVEL, Math.floor(level) || 0));
    const key = `${clamped}:${this.scale.toFixed(3)}:${this.dpr}`;
    const cached = this.sprites.get(key);
    if (cached) return cached;

    const info = LEVELS[clamped];
    const worldRadius = info.r;
    const worldSize = worldRadius * 2 * this.spritePadding;
    const pixels = Math.max(24, Math.ceil(worldSize * this.scale * this.dpr));
    const canvas = document.createElement('canvas');
    canvas.width = pixels;
    canvas.height = pixels;
    const ctx = canvas.getContext('2d');
    const factor = pixels / worldSize;
    ctx.translate(pixels / 2, pixels / 2);
    ctx.scale(factor, factor);
    paintButton(ctx, worldRadius, info.color, clamped);
    const sprite = { canvas, worldSize };
    this.sprites.set(key, sprite);
    return sprite;
  }

  addMergeFx(x, y, level) {
    const info = LEVELS[Math.max(0, Math.min(MAX_LEVEL, level))];
    const count = 7 + level;
    for (let i = 0; i < count; i += 1) {
      const angle = (Math.PI * 2 * i) / count + Math.random() * 0.5;
      const speed = 60 + Math.random() * 120;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life: 0.42 + Math.random() * 0.25,
        maxLife: 0.7,
        size: 2.4 + Math.random() * (2 + level * 0.55),
        color: info.color,
      });
    }
    this.rings.push({ x, y, from: info.r * 0.5, to: info.r * 1.5, life: 0.34, maxLife: 0.34, color: info.color });
  }

  addGoldenFx(x, y) {
    for (let i = 0; i < 22; i += 1) {
      const angle = (Math.PI * 2 * i) / 22;
      const speed = 120 + Math.random() * 190;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 60,
        life: 0.6 + Math.random() * 0.4,
        maxLife: 1,
        size: 2.5 + Math.random() * 4,
        color: i % 3 === 0 ? '#E0B23C' : '#FED78C',
      });
    }
    this.rings.push({ x, y, from: 20, to: 120, life: 0.5, maxLife: 0.5, color: '#E0B23C' });
  }

  addPopup(x, y, text, color = INK) {
    this.popups.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  update(dt) {
    const step = Math.max(0, Math.min(0.05, Number(dt) || 0));
    for (const particle of this.particles) {
      particle.life -= step;
      particle.vy += 780 * step;
      particle.x += particle.vx * step;
      particle.y += particle.vy * step;
      particle.vx *= 0.99;
    }
    this.particles = this.particles.filter((particle) => particle.life > 0);
    for (const ring of this.rings) ring.life -= step;
    this.rings = this.rings.filter((ring) => ring.life > 0);
    for (const popup of this.popups) {
      popup.life -= step;
      popup.y -= 34 * step;
    }
    this.popups = this.popups.filter((popup) => popup.life > 0);
  }

  /** Apply the world → canvas transform for this frame. */
  begin() {
    const { ctx, dpr } = this;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
    const s = this.scale * dpr;
    ctx.setTransform(s, 0, 0, s, this.view.offsetX * dpr, this.view.offsetY * dpr);
  }

  drawBackground() {
    const { ctx } = this;
    const { stageWidth, stageHeight, offsetX, offsetY, scale } = this.view;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const height = stageHeight;
    const bg = ctx.createLinearGradient(0, 0, 0, height);
    bg.addColorStop(0, '#FFFDF7');
    bg.addColorStop(0.55, '#FFF8EA');
    bg.addColorStop(1, '#FBEFDD');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, stageWidth, height);

    const glow = ctx.createRadialGradient(
      offsetX + WORLD.jarWidth * scale * 0.5,
      offsetY + WORLD.jarHeight * scale * 0.35,
      10,
      offsetX + WORLD.jarWidth * scale * 0.5,
      offsetY + WORLD.jarHeight * scale * 0.35,
      Math.max(stageWidth, height) * 0.75,
    );
    glow.addColorStop(0, 'rgba(210, 208, 255, 0.42)');
    glow.addColorStop(0.55, 'rgba(233, 232, 255, 0.22)');
    glow.addColorStop(1, 'rgba(255, 253, 247, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, stageWidth, height);

    // Two soft brand blobs, far behind the jar.
    const blobs = [
      { x: 0.14, y: 0.18, r: 0.26, color: 'rgba(254, 215, 140, 0.34)' },
      { x: 0.88, y: 0.12, r: 0.22, color: 'rgba(232, 98, 62, 0.14)' },
    ];
    for (const blob of blobs) {
      const gradient = ctx.createRadialGradient(
        stageWidth * blob.x,
        height * blob.y,
        4,
        stageWidth * blob.x,
        height * blob.y,
        Math.max(stageWidth, height) * blob.r,
      );
      gradient.addColorStop(0, blob.color);
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, stageWidth, height);
    }
    ctx.restore();
  }

  drawJarBack() {
    const { ctx } = this;
    const r = WORLD.corner;
    const w = WORLD.jarWidth;
    const h = WORLD.jarHeight;

    // Table shadow under the jar.
    const shadow = ctx.createRadialGradient(w / 2, h + 6, 10, w / 2, h + 6, w * 0.62);
    shadow.addColorStop(0, 'rgba(31, 39, 66, 0.22)');
    shadow.addColorStop(0.6, 'rgba(31, 39, 66, 0.08)');
    shadow.addColorStop(1, 'rgba(31, 39, 66, 0)');
    ctx.fillStyle = shadow;
    ctx.beginPath();
    ctx.ellipse(w / 2, h + 2, w * 0.6, 26, 0, 0, Math.PI * 2);
    ctx.fill();

    roundRectPath(ctx, 0, 0, w, h, 26, r);
    const glass = ctx.createLinearGradient(0, 0, w, h);
    glass.addColorStop(0, 'rgba(255, 255, 255, 0.58)');
    glass.addColorStop(0.45, 'rgba(255, 255, 255, 0.3)');
    glass.addColorStop(1, 'rgba(255, 255, 255, 0.44)');
    ctx.fillStyle = glass;
    ctx.fill();

    // Inner floor shade, as if glass thickens at the bottom.
    const floor = ctx.createLinearGradient(0, h - 120, 0, h);
    floor.addColorStop(0, 'rgba(31, 39, 66, 0)');
    floor.addColorStop(1, 'rgba(31, 39, 66, 0.07)');
    ctx.fillStyle = floor;
    ctx.fill();

    ctx.strokeStyle = 'rgba(31, 39, 66, 0.14)';
    ctx.lineWidth = 2;
    roundRectPath(ctx, 1, 1, w - 2, h - 2, 26, r - 1);
    ctx.stroke();
  }

  drawOverflowLine(overflow) {
    const { ctx } = this;
    const y = 74;
    const pulse = 0.35 + Math.min(1, overflow) * 0.65;
    ctx.save();
    ctx.setLineDash([9, 9]);
    ctx.lineWidth = 1.6 + Math.min(1, overflow) * 2.4;
    ctx.strokeStyle = `rgba(232, 98, 62, ${0.22 + pulse * 0.5})`;
    ctx.beginPath();
    ctx.moveTo(10, y);
    ctx.lineTo(WORLD.jarWidth - 10, y);
    ctx.stroke();
    ctx.setLineDash([]);
    if (overflow > 0.02) {
      ctx.fillStyle = `rgba(232, 98, 62, ${0.1 + Math.min(1, overflow) * 0.18})`;
      roundRectPath(ctx, 6, y - 3, WORLD.jarWidth - 12, 6, 3, 3);
      ctx.fill();
    }
    ctx.restore();
  }

  drawJarFront() {
    const { ctx } = this;
    const w = WORLD.jarWidth;
    const h = WORLD.jarHeight;

    // Everything that belongs to the glass is clipped to the jar, so no rim
    // or highlight can ever paint outside the silhouette.
    ctx.save();
    roundRectPath(ctx, 0, 0, w, h, 26, WORLD.corner);
    ctx.clip();

    // Left glass highlight.
    const left = ctx.createLinearGradient(0, 30, 0, h - 60);
    left.addColorStop(0, 'rgba(255, 255, 255, 0)');
    left.addColorStop(0.3, 'rgba(255, 255, 255, 0.62)');
    left.addColorStop(0.75, 'rgba(255, 255, 255, 0.14)');
    left.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = left;
    roundRectPath(ctx, 14, 24, 17, h - 88, 9, 9);
    ctx.fill();

    // Right, thinner highlight.
    ctx.globalAlpha = 0.55;
    ctx.fillStyle = left;
    roundRectPath(ctx, w - 26, 42, 9, h - 140, 5, 5);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Thick lip band at the neck.
    const lip = ctx.createLinearGradient(0, 0, 0, 20);
    lip.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
    lip.addColorStop(0.55, 'rgba(255, 255, 255, 0.4)');
    lip.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = lip;
    ctx.fillRect(0, 0, w, 20);

    // Inner shading along the glass edge: a wide, faint stroke is clipped to
    // the jar and reads as thickness of the glass.
    roundRectPath(ctx, 1, 1, w - 2, h - 2, 26, WORLD.corner - 1);
    ctx.strokeStyle = 'rgba(31, 39, 66, 0.07)';
    ctx.lineWidth = 11;
    ctx.stroke();
    roundRectPath(ctx, 0.5, 0.5, w - 1, h - 1, 26, WORLD.corner);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.6)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.restore();

    // Mouth of the jar: a soft ellipse that reads as a glass rim, not a lid.
    ctx.save();
    roundRectPath(ctx, 0, 0, w, h, 26, WORLD.corner);
    ctx.clip();
    ctx.beginPath();
    ctx.ellipse(w / 2, 5, w / 2 - 9, 9, 0, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(w / 2, 7, w / 2 - 9, 9, 0, 0, Math.PI);
    ctx.strokeStyle = 'rgba(31, 39, 66, 0.1)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();
  }

  drawButtons(game) {
    const { ctx } = this;
    for (const body of game.bodies) {
      const sprite = this.spriteFor(body.level);
      const size = sprite.worldSize;
      ctx.save();
      ctx.translate(body.x, body.y);
      ctx.rotate(body.angle || 0);
      ctx.drawImage(sprite.canvas, -size / 2, -size / 2, size, size);
      ctx.restore();
    }
  }

  drawDropper(dropperX, nextLevel, aiming) {
    const { ctx } = this;
    const x = Math.max(20, Math.min(WORLD.jarWidth - 20, dropperX));
    const info = LEVELS[nextLevel];
    const bob = Math.sin(performance.now() / 420) * 2.4;
    const y = -info.r - 14 + bob;
    const pressed = aiming ? 1.06 : 1;

    // Guide line down the jar.
    ctx.save();
    ctx.setLineDash([3, 10]);
    ctx.lineWidth = 1.4;
    ctx.strokeStyle = 'rgba(31, 39, 66, 0.16)';
    ctx.beginPath();
    ctx.moveTo(x, y + info.r + 6);
    ctx.lineTo(x, WORLD.jarHeight - 8);
    ctx.stroke();
    ctx.restore();

    // Spool above the button.
    const spoolY = y - info.r - 44;
    ctx.save();
    ctx.translate(x, spoolY);
    roundRectPath(ctx, -30, -13, 60, 26, 9, 9);
    ctx.fillStyle = '#D2D0FF';
    ctx.fill();
    ctx.strokeStyle = 'rgba(31, 39, 66, 0.22)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    for (const side of [-1, 1]) {
      roundRectPath(ctx, side * 24 - 5, -17, 10, 34, 4, 4);
      ctx.fillStyle = '#6260C6';
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(98, 96, 198, 0.55)';
    ctx.lineWidth = 1.2;
    for (let i = -2; i <= 2; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-20, i * 4.4);
      ctx.lineTo(20, i * 4.4);
      ctx.stroke();
    }
    ctx.restore();

    // Thread from the spool to the button.
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x, spoolY + 14);
    ctx.quadraticCurveTo(x + 7, spoolY + 30, x, y - info.r * 0.92);
    ctx.strokeStyle = 'rgba(31, 39, 66, 0.35)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.restore();

    const sprite = this.spriteFor(nextLevel);
    const size = sprite.worldSize * pressed;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(performance.now() / 700) * 0.04);
    ctx.drawImage(sprite.canvas, -size / 2, -size / 2, size, size);
    ctx.restore();
  }

  drawEffects() {
    const { ctx } = this;
    for (const ring of this.rings) {
      const progress = 1 - ring.life / ring.maxLife;
      const radius = ring.from + (ring.to - ring.from) * progress;
      ctx.beginPath();
      ctx.arc(ring.x, ring.y, radius, 0, Math.PI * 2);
      ctx.strokeStyle = ring.color;
      ctx.globalAlpha = Math.max(0, 1 - progress) * 0.55;
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    for (const particle of this.particles) {
      const alpha = Math.max(0, Math.min(1, particle.life / particle.maxLife));
      ctx.globalAlpha = alpha;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
      ctx.fillStyle = particle.color;
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    for (const popup of this.popups) {
      const progress = 1 - popup.life / popup.maxLife;
      ctx.globalAlpha = Math.max(0, 1 - progress * progress);
      ctx.font = '700 17px Onest, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
      ctx.fillText(popup.text, popup.x + 1, popup.y + 1);
      ctx.fillStyle = popup.color;
      ctx.fillText(popup.text, popup.x, popup.y);
    }
    ctx.globalAlpha = 1;
  }

  draw(state) {
    const { game } = state;
    this.drawBackground();
    this.begin();
    this.drawJarBack();
    this.drawOverflowLine(game ? game.overflow : 0);
    if (game) this.drawButtons(game);
    this.drawEffects();
    this.drawJarFront();
    if (state.showDropper) this.drawDropper(state.dropperX, game ? game.nextLevel : 0, state.aiming);
  }
}
