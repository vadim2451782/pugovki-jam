/**
 * Button chain for «Банка пуговиц».
 *
 * Nine sizes. Two buttons of the same level that touch merge into the next
 * one; two golden buttons (level 8) burst into points. Sizes are in CSS pixels
 * of the game field and must stay in sync with merge-layout.js.
 *
 * Colours follow the «Пуговки» brandbook where it has a suitable role, with a
 * few tints between the brand hues so neighbouring sizes stay distinguishable.
 */

export const LEVELS = Object.freeze([
  { r: 22, color: '#E8623E', name: 'крошка' },
  { r: 26, color: '#F2A03D', name: 'пуговка' },
  { r: 31, color: '#FED78C', name: 'солнышко' },
  { r: 37, color: '#7FC8A9', name: 'листик' },
  { r: 46, color: '#41A0A0', name: 'волна' },
  { r: 56, color: '#6260C6', name: 'фиалка' },
  { r: 67, color: '#4A55A2', name: 'слива' },
  { r: 79, color: '#1F2742', name: 'ночка' },
  { r: 92, color: '#E0B23C', name: 'золотая' },
]);

export const MAX_LEVEL = LEVELS.length - 1;

/** Levels that can come out of the dropper, with weights (index = level). */
export const SPAWN_WEIGHTS = Object.freeze([4, 3, 2, 1]);

/**
 * Points for merging two buttons of `level` into `level + 1`
 * (triangular numbers: 3/6/10/15/21/28/36/45).
 */
export const MERGE_POINTS = Object.freeze([0, 1, 3, 6, 10, 15, 21, 28, 36]);

/** Two golden buttons vanish; that is the biggest single reward in a run. */
export const GOLDEN_BURST_POINTS = 80;

export function pointsForMerge(resultLevel) {
  const level = Math.floor(Number(resultLevel));
  if (!Number.isFinite(level) || level < 0) return 0;
  return MERGE_POINTS[Math.min(MAX_LEVEL, level)] ?? 0;
}

/** Pick the level of the next button. `random` is injectable for tests. */
export function pickSpawnLevel(random = Math.random) {
  const total = SPAWN_WEIGHTS.reduce((sum, weight) => sum + weight, 0);
  let roll = Math.max(0, Math.min(0.999999, Number(random()) || 0)) * total;
  for (let level = 0; level < SPAWN_WEIGHTS.length; level += 1) {
    roll -= SPAWN_WEIGHTS[level];
    if (roll < 0) return level;
  }
  return 0;
}

export function levelInfo(level) {
  return LEVELS[Math.max(0, Math.min(MAX_LEVEL, Math.floor(Number(level) || 0)))];
}
