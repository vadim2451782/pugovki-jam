/**
 * Fixed game field and the transform that fits it into the screen.
 *
 * The jar is always 330 × 430 world units, whatever the phone is. The canvas
 * scales the whole field uniformly instead of rebuilding the world, so the
 * physics and the balance stay identical on a 320 px screen and on a tablet,
 * and a resize or an orientation change never disturbs a running pile.
 */

export const WORLD = Object.freeze({
  jarWidth: 330,
  jarHeight: 430,
  corner: 100,
  /** Reserved space above the jar for the dropper and the falling button. */
  headroom: 110,
  margin: 12,
  minScale: 0.5,
  maxScale: 1.5,
});

/** Total height of the drawn area: headroom above the jar plus the jar. */
export const CONTENT_HEIGHT = WORLD.jarHeight + WORLD.headroom;

/**
 * Fit the field into a CSS-pixel stage and return the view transform.
 * `offsetX/offsetY` place world (0, 0) on the canvas; `scale` is uniform.
 */
export function computeView(stageWidth, stageHeight) {
  const w = Math.max(120, Number(stageWidth) || 0);
  const h = Math.max(160, Number(stageHeight) || 0);
  const availableWidth = Math.max(80, w - WORLD.margin * 2);
  const availableHeight = Math.max(100, h - WORLD.margin * 2);
  const raw = Math.min(availableWidth / WORLD.jarWidth, availableHeight / CONTENT_HEIGHT);
  const scale = Math.max(WORLD.minScale, Math.min(WORLD.maxScale, raw));
  const offsetX = (w - WORLD.jarWidth * scale) / 2;
  const offsetY = (h - CONTENT_HEIGHT * scale) / 2 + WORLD.headroom * scale;
  return {
    stageWidth: w,
    stageHeight: h,
    scale,
    offsetX,
    offsetY,
    jar: {
      x: offsetX,
      y: offsetY,
      width: WORLD.jarWidth * scale,
      height: WORLD.jarHeight * scale,
    },
  };
}

/** Stage point (CSS px) → jar-local world x. */
export function toWorldX(view, stageX) {
  return (stageX - view.offsetX) / view.scale;
}

/** Jar-local world y → stage y. */
export function toStageY(view, worldY) {
  return view.offsetY + worldY * view.scale;
}
