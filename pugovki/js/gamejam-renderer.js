/**
 * Presentation for the contest page: cream brand background, glossy sewing
 * buttons with holes, a pincushion launcher and a light aiming line.
 *
 * The renderer subclasses the shared Canvas renderer and only overrides the
 * parts that are contest-specific. It is loaded by `gamejam-main.js` only;
 * the store and PWA entries never import it.
 */
import { COLOR_BY_ID } from './config.js';
import { Renderer } from './renderer.js';
import { BRAND } from './gamejam-theme.js';

const TAU = Math.PI * 2;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));

function rgba(hex, alpha) {
  const value = String(hex || '').replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const n = parseInt(full, 16);
  if (!Number.isFinite(n)) return `rgba(31, 39, 66, ${alpha})`;
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

function pointAt(points, distance) {
  let travelled = 0;
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1];
    const b = points[i];
    const segment = Math.hypot(b.x - a.x, b.y - a.y);
    if (travelled + segment >= distance) {
      const t = segment ? (distance - travelled) / segment : 0;
      return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
    }
    travelled += segment;
  }
  return points[points.length - 1];
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

export class GamejamRenderer extends Renderer {
  constructor(canvas) {
    super(canvas);
    this.skinColor = BRAND.violet;
  }

  /* ----------------------------------------------------------- buttons --- */

  makeBubbleSprite(color) {
    const sprite = super.makeBubbleSprite(color);
    const g = sprite.canvas.getContext('2d');
    const R = this.layout.radius;
    const cx = R + sprite.pad;
    const cy = R + sprite.pad;
    g.save();
    g.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // Inner stitched edge: a real button has a raised rim.
    g.beginPath();
    g.arc(cx, cy, R * 0.79, 0, TAU);
    g.strokeStyle = 'rgba(31, 39, 66, 0.14)';
    g.lineWidth = Math.max(1, R * 0.035);
    g.stroke();

    g.beginPath();
    g.arc(cx, cy, R * 0.70, 0, TAU);
    g.setLineDash([Math.max(1.4, R * 0.10), Math.max(1.2, R * 0.08)]);
    g.strokeStyle = 'rgba(255, 253, 247, 0.35)';
    g.lineWidth = Math.max(1, R * 0.03);
    g.stroke();
    g.setLineDash([]);

    // Two holes with a short cream thread between them.
    const holeDx = R * 0.235;
    const holeR = Math.max(1.2, R * 0.092);
    for (const sign of [-1, 1]) {
      g.beginPath();
      g.ellipse(cx + sign * holeDx, cy, holeR, holeR * 1.08, 0, 0, TAU);
      g.fillStyle = 'rgba(31, 39, 66, 0.54)';
      g.fill();
      g.strokeStyle = 'rgba(255, 253, 247, 0.26)';
      g.lineWidth = Math.max(0.8, R * 0.022);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(cx - holeDx + holeR * 1.15, cy);
    g.lineTo(cx + holeDx - holeR * 1.15, cy);
    g.strokeStyle = 'rgba(255, 253, 247, 0.62)';
    g.lineWidth = Math.max(1, R * 0.035);
    g.lineCap = 'round';
    g.stroke();

    // A tiny stitch tick above and below the thread gives the button texture.
    g.beginPath();
    g.moveTo(cx, cy - holeR * 2.1);
    g.lineTo(cx, cy - holeR * 1.35);
    g.moveTo(cx, cy + holeR * 1.35);
    g.lineTo(cx, cy + holeR * 2.1);
    g.strokeStyle = 'rgba(255, 253, 247, 0.30)';
    g.lineWidth = Math.max(0.8, R * 0.022);
    g.stroke();

    g.restore();
    return sprite;
  }

  /* -------------------------------------------------------- background --- */

  drawBackground() {
    const ctx = this.ctx;
    const { width: w, height: h } = this;
    const layout = this.layout;

    ctx.fillStyle = BRAND.cream;
    ctx.fillRect(0, 0, w, h);

    // Soft lavender light from the top, like a shop window.
    const glow = ctx.createRadialGradient(w * 0.5, h * 0.04, 8, w * 0.5, h * 0.1, h * 0.72);
    glow.addColorStop(0, 'rgba(210, 208, 255, 0.72)');
    glow.addColorStop(0.45, 'rgba(233, 232, 255, 0.42)');
    glow.addColorStop(1, 'rgba(255, 253, 247, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);

    // Faint dotted fabric grid.
    ctx.save();
    ctx.fillStyle = 'rgba(98, 96, 198, 0.10)';
    const step = Math.max(24, Math.min(34, w * 0.075));
    for (let y = step * 0.75; y < h; y += step) {
      for (let x = step * ((Math.round(y / step) % 2) * 0.5 + 0.35); x < w; x += step) {
        ctx.beginPath();
        ctx.arc(x, y, Math.max(0.7, w * 0.0018), 0, TAU);
        ctx.fill();
      }
    }
    ctx.restore();

    // A few soft colour spots keep the cream field from looking flat.
    const spots = [
      { x: w * 0.13, y: h * 0.34, r: w * 0.22, c: 'rgba(232, 98, 62, 0.045)' },
      { x: w * 0.9, y: h * 0.58, r: w * 0.26, c: 'rgba(98, 96, 198, 0.05)' },
      { x: w * 0.55, y: h * 0.9, r: w * 0.3, c: 'rgba(254, 215, 140, 0.12)' },
    ];
    for (const spot of spots) {
      const gradient = ctx.createRadialGradient(spot.x, spot.y, 0, spot.x, spot.y, spot.r);
      gradient.addColorStop(0, spot.c);
      gradient.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = gradient;
      ctx.fillRect(spot.x - spot.r, spot.y - spot.r, spot.r * 2, spot.r * 2);
    }

    if (!layout) return;

    // Ceiling seam.
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([7, 7]);
    ctx.strokeStyle = 'rgba(31, 39, 66, 0.16)';
    ctx.lineWidth = 2;
    ctx.moveTo(layout.left, layout.top - 3);
    ctx.lineTo(layout.right, layout.top - 3);
    ctx.stroke();
    ctx.restore();

    // Danger line — a sewn coral seam, not an alarm.
    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([5, 7]);
    ctx.lineDashOffset = -this.time * 10;
    ctx.strokeStyle = 'rgba(232, 98, 62, 0.48)';
    ctx.lineWidth = 2;
    ctx.moveTo(layout.left + 4, layout.dangerY);
    ctx.lineTo(layout.right - 4, layout.dangerY);
    ctx.stroke();
    ctx.restore();
  }

  /* --------------------------------------------------------------- aim --- */

  drawAim(view) {
    const game = this.game;
    const layout = this.layout;
    if (!game || !layout || game.phase !== 'aim' || view.flying) return;
    const trace = view.aimTrace;
    if (!trace || !trace.points || trace.points.length < 2) return;

    const ctx = this.ctx;
    const R = layout.radius;
    const color = COLOR_BY_ID[game.current] || { base: BRAND.violet, light: BRAND.lavender };
    const active = view.aiming ? 1 : 0.58;

    ctx.save();
    ctx.beginPath();
    ctx.moveTo(trace.points[0].x, trace.points[0].y);
    for (let i = 1; i < trace.points.length; i += 1) {
      ctx.lineTo(trace.points[i].x, trace.points[i].y);
    }
    ctx.setLineDash([4, 7]);
    ctx.strokeStyle = rgba(BRAND.navy, 0.22 * active);
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // Dotted aim beads in the loaded colour.
    const spacing = Math.max(15, R * 0.9);
    for (let distance = spacing; distance < trace.length; distance += spacing) {
      const point = pointAt(trace.points, distance);
      const fade = 1 - distance / Math.max(trace.length, 1);
      ctx.beginPath();
      ctx.arc(point.x, point.y, Math.max(1.3, R * 0.08), 0, TAU);
      ctx.fillStyle = rgba(color.base, (0.32 + 0.42 * fade) * active);
      ctx.fill();
    }

    // A light dashed ring where the button will land — helpful without a ghost.
    if (trace.snap) {
      const x = layout.cellX(trace.snap.r, trace.snap.c);
      const y = layout.cellY(trace.snap.r);
      ctx.save();
      ctx.beginPath();
      ctx.arc(x, y, R * 0.62, 0, TAU);
      ctx.setLineDash([4, 5]);
      ctx.strokeStyle = rgba(color.base, 0.42 * active);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    if (trace.contact) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(trace.contact.x, trace.contact.y, R * 0.18, 0, TAU);
      ctx.fillStyle = rgba(color.base, 0.55 * active);
      ctx.fill();
      ctx.restore();
    }
  }

  /* ------------------------------------------------------------- shooter --- */

  drawShooter(view) {
    const ctx = this.ctx;
    const layout = this.layout;
    if (!layout || !this.game) return;
    const R = layout.radius;
    const angle = view.aimAngle ?? -Math.PI / 2;
    const muzzle = this.getMuzzle(angle);
    const pivotX = layout.shooterX;
    const pivotY = layout.shooterY + R * 0.35;
    const game = this.game;

    // Contact shadow.
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(pivotX, pivotY + R * 0.9, R * 2.15, R * 0.55, 0, 0, TAU);
    ctx.fillStyle = 'rgba(31, 39, 66, 0.10)';
    ctx.fill();
    ctx.restore();

    // Pincushion base.
    ctx.save();
    ctx.translate(pivotX, pivotY + R * 0.45);
    ctx.beginPath();
    ctx.ellipse(0, 0, R * 2.0, R * 1.12, 0, 0, TAU);
    const plate = ctx.createLinearGradient(0, -R * 1.1, 0, R * 1.1);
    plate.addColorStop(0, BRAND.white);
    plate.addColorStop(0.55, BRAND.sand);
    plate.addColorStop(1, '#F4D9A8');
    ctx.fillStyle = plate;
    ctx.strokeStyle = rgba(BRAND.coral, 0.55);
    ctx.lineWidth = Math.max(1.4, R * 0.055);
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(0, -R * 0.05, R * 1.5, R * 0.78, 0, 0, TAU);
    ctx.setLineDash([4, 5]);
    ctx.strokeStyle = rgba(BRAND.violet, 0.42);
    ctx.lineWidth = Math.max(1, R * 0.035);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.beginPath();
    ctx.arc(0, -R * 0.12, R * 0.52, 0, TAU);
    ctx.fillStyle = BRAND.yellow;
    ctx.strokeStyle = rgba(BRAND.navy, 0.22);
    ctx.lineWidth = Math.max(1, R * 0.03);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Needle arm.
    ctx.save();
    ctx.translate(pivotX, pivotY);
    ctx.rotate(angle + Math.PI / 2);
    const armLength = R * 2.15;
    const armWidth = R * 0.28;
    roundRect(ctx, -armWidth / 2, -armLength, armWidth, armLength, armWidth * 0.5);
    const arm = ctx.createLinearGradient(-armWidth / 2, 0, armWidth / 2, 0);
    arm.addColorStop(0, '#4A3E86');
    arm.addColorStop(0.5, BRAND.violet);
    arm.addColorStop(1, '#3B2F73');
    ctx.fillStyle = arm;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 253, 247, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();

    // Needle tip collar.
    ctx.beginPath();
    ctx.ellipse(0, -armLength + R * 0.1, R * 0.36, R * 0.16, 0, 0, TAU);
    ctx.fillStyle = BRAND.lavender;
    ctx.strokeStyle = rgba(BRAND.navy, 0.25);
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Loaded button.
    if (!view.flying && game.phase === 'aim' && game.current) {
      const pulse = 1 + Math.sin(this.time * 4) * 0.012;
      ctx.save();
      ctx.beginPath();
      ctx.arc(muzzle.x, muzzle.y + R * 0.15, R * 0.95, 0, TAU);
      ctx.fillStyle = 'rgba(31, 39, 66, 0.07)';
      ctx.fill();
      ctx.restore();
      this.drawSpriteAt(game.current, muzzle.x, muzzle.y, R * pulse, 1);
    }

    // Next button on its little pedestal.
    const next = this.getNextBubblePosition();
    const nextHovered = view.nextHovered;
    ctx.save();
    ctx.translate(next.x, next.y);
    ctx.beginPath();
    ctx.ellipse(0, next.radius * 0.95, next.radius * 1.18, next.radius * 0.42, 0, 0, TAU);
    ctx.fillStyle = BRAND.sand;
    ctx.strokeStyle = rgba(BRAND.coral, 0.45);
    ctx.lineWidth = 1;
    ctx.fill();
    ctx.stroke();

    if (game.next) {
      this.drawSpriteAt(game.next, 0, -next.radius * 0.15, next.radius * (nextHovered ? 1.1 : 1), 0.98);
    }

    // Swap arrows.
    const arrowRadius = next.radius * 1.34;
    ctx.strokeStyle = nextHovered ? rgba(BRAND.coral, 0.95) : rgba(BRAND.navy, 0.45);
    ctx.lineWidth = 1.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, -next.radius * 0.15, arrowRadius, -0.55, 0.9);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, -next.radius * 0.15, arrowRadius, Math.PI - 0.55, Math.PI + 0.9);
    ctx.stroke();
    const ax = Math.cos(0.9) * arrowRadius;
    const ay = Math.sin(0.9) * arrowRadius - next.radius * 0.15;
    ctx.beginPath();
    ctx.moveTo(ax - 3, ay - 1);
    ctx.lineTo(ax + 2, ay + 4);
    ctx.lineTo(ax - 5, ay + 5);
    ctx.closePath();
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();

    if (nextHovered) {
      ctx.beginPath();
      ctx.arc(0, -next.radius * 0.15, next.radius * 1.55, 0, TAU);
      ctx.strokeStyle = rgba(BRAND.coral, 0.28);
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }
}
