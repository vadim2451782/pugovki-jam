/**
 * Field layout for «Нитка».
 *
 * Level points are normalised 0…1. The field is the largest rectangle that
 * fits the stage with a modest vertical stretch (1.12), so the figure uses the
 * tall phone screen instead of sitting in a small square. Everything is drawn
 * in stage pixels; a resize only recomputes the mapping, never the puzzle.
 */

export const FIELD_ASPECT = 1.12;

export function computeLayout(stageWidth, stageHeight) {
  const width = Math.max(120, Number(stageWidth) || 0);
  const height = Math.max(160, Number(stageHeight) || 0);
  const padding = 12;
  const maxWidth = Math.max(80, width - padding * 2);
  const maxHeight = Math.max(100, height - padding * 2);
  const fieldWidth = Math.min(maxWidth, maxHeight / FIELD_ASPECT);
  const fieldHeight = fieldWidth * FIELD_ASPECT;
  const offsetX = (width - fieldWidth) / 2;
  const offsetY = (height - fieldHeight) / 2;
  const size = Math.min(fieldWidth, fieldHeight);
  const radius = Math.max(11, size * 0.062);
  const hit = Math.max(radius * 1.65, size * 0.078);
  // Keep every button fully inside the canvas: the normalised 0…1 box is
  // inset by one radius on each side.
  const inset = Math.min(0.12, radius / size);
  const innerWidth = fieldWidth * (1 - inset * 2);
  const innerHeight = fieldHeight * (1 - inset * 2);
  const originX = offsetX + fieldWidth * inset;
  const originY = offsetY + fieldHeight * inset;

  return {
    width,
    height,
    fieldWidth,
    fieldHeight,
    size,
    offsetX,
    offsetY,
    radius,
    hit,
    toScreen([x, y]) {
      return { x: originX + x * innerWidth, y: originY + y * innerHeight };
    },
    fromScreen(x, y) {
      return [(x - originX) / innerWidth, (y - originY) / innerHeight];
    },
    nearestPoint(stageX, stageY, points) {
      let best = null;
      let bestDistance = Infinity;
      for (let i = 0; i < points.length; i += 1) {
        const px = originX + points[i][0] * innerWidth;
        const py = originY + points[i][1] * innerHeight;
        const distance = Math.hypot(stageX - px, stageY - py);
        if (distance < bestDistance) {
          bestDistance = distance;
          best = i;
        }
      }
      return bestDistance <= hit ? best : null;
    },
  };
}
