/**
 * Three short contest rounds for «Лопай пуговки».
 *
 * Unlike the 1000-level campaign, these boards are deliberately compact:
 * 32 / 42 / 53 buttons, 3 / 4 / 4 colours and 9 / 12 / 15 shots. The target
 * pace is 20–45 seconds per round for a human, so one paid session stays inside
 * the contest's 1–3 minute window even when the player reaches the finale.
 *
 * Rows use the engine's 11/10 staggered widths and digits 1..4 for colours.
 * The patterns are fixed (not random) so a run is fair and repeatable.
 */
import { GAMEJAM_PALETTE } from './gamejam-theme.js';

const EVEN_WIDTH = 11;
const ODD_WIDTH = 10;

const widthFor = (row) => (row % 2 === 0 ? EVEN_WIDTH : ODD_WIDTH);

function countBubbles(rows) {
  return rows.reduce((sum, row) => sum + [...row].filter((ch) => ch !== '.').length, 0);
}

function makeLevel({ id, round, name, subtitle, rows, colors, shots }) {
  if (!Array.isArray(rows) || !rows.length) throw new Error(`gamejam level ${id}: no rows`);
  rows.forEach((row, index) => {
    if (row.length !== widthFor(index)) {
      throw new Error(`gamejam level ${id}: row ${index} is ${row.length}, expected ${widthFor(index)}`);
    }
    if (!/^[1-6.]+$/.test(row)) throw new Error(`gamejam level ${id}: bad row ${index}`);
    for (const ch of row) {
      if (ch !== '.' && Number(ch) > colors) {
        throw new Error(`gamejam level ${id}: colour ${ch} outside palette of ${colors}`);
      }
    }
  });
  const palette = GAMEJAM_PALETTE.slice(0, colors);
  return Object.freeze({
    id,
    round,
    name,
    subtitle,
    rows: Object.freeze([...rows]),
    colors,
    palette: Object.freeze(palette),
    shots,
    totalBubbles: countBubbles(rows),
    hint: `${colors} ${colors === 3 ? 'цвета' : 'цвета'} · ${shots} ходов`,
  });
}

/**
 * Round 1 — warm-up. Wide diagonal bands make it easy to find a first cluster;
 * nine shots is enough for a careful player and still leaves the board tense.
 */
const ROUND_ONE = [
  '11122233311',
  '1222333111',
  '22333111222',
];

/**
 * Round 2 — workshop. Two-button bands and four colours; twelve shots rewards
 * aiming at seams instead of firing at random.
 */
const ROUND_TWO = [
  '11223344112',
  '2233441122',
  '33441122334',
  '4411223344',
];

/**
 * Round 3 — the showcase. Five rows, four colours, fifteen shots. The diagonal
 * mosaic looks like a patchwork and punishes careless high shots.
 */
const ROUND_THREE = [
  '14433221144',
  '4332211443',
  '32211443322',
  '2114433221',
  '14433221144',
];

export const GAMEJAM_LEVELS = Object.freeze([
  makeLevel({
    id: 'warmup',
    round: 1,
    name: 'Разминка',
    subtitle: 'Собери первые три',
    rows: ROUND_ONE,
    colors: 3,
    shots: 9,
  }),
  makeLevel({
    id: 'workshop',
    round: 2,
    name: 'Мастерская',
    subtitle: 'Пуговки уже в работе',
    rows: ROUND_TWO,
    colors: 4,
    shots: 12,
  }),
  makeLevel({
    id: 'showcase',
    round: 3,
    name: 'Витрина',
    subtitle: 'Последний заказ',
    rows: ROUND_THREE,
    colors: 4,
    shots: 15,
  }),
]);

export const MAX_ROUNDS = GAMEJAM_LEVELS.length;

export function levelForRound(index) {
  return GAMEJAM_LEVELS[Math.max(0, Math.min(MAX_ROUNDS - 1, Number(index) || 0))];
}
