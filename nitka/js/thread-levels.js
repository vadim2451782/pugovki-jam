/**
 * Hand-drawn levels for «Нитка».
 *
 * Every level is authored around a known one-stroke solution: points are given
 * in normalised 0…1 coordinates, and `solution` lists the order that stitches
 * them all. Because the level is built from its solution, a level can never be
 * unsolvable — the unit tests re-check that claim on every run.
 *
 * `reach` is the maximum length of a thread segment in these normalised units.
 * It is derived from the longest edge of the authored solution (×1.12), so the
 * intended move is always possible and a wild jump across the board is not.
 *
 * Six figures in total: one warm-up (arc) and a rotating track of five more.
 * A session shows the arc plus three figures from the track, so a replay always
 * brings a pattern the player has not seen yet.
 */

export const LEVELS = Object.freeze([
  {
    id: 'arc',
    name: 'Дуга',
    shape: 'первый стежок',
    intro: 'Веди нитку по дуге',
    points: [
      [0.376, 0.881],
      [0.226, 0.71],
      [0.181, 0.463],
      [0.26, 0.23],
      [0.432, 0.094],
      [0.636, 0.105],
      [0.798, 0.259],
    ],
    solution: [0, 1, 2, 3, 4, 5, 6],
    reach: 0.281,
    palette: ['#E8623E', '#F2A03D', '#FED78C', '#7FC8A9', '#41A0A0', '#F2A03D', '#E8623E'],
    thread: '#E8623E',
  },
  {
    id: 'lightning',
    name: 'Молния',
    shape: 'зигзаг',
    intro: 'Зигзаг сверху вниз',
    points: [
      [0.62, 0.05],
      [0.4, 0.16],
      [0.64, 0.28],
      [0.38, 0.4],
      [0.62, 0.52],
      [0.36, 0.64],
      [0.58, 0.76],
      [0.4, 0.95],
    ],
    solution: [0, 1, 2, 3, 4, 5, 6, 7],
    reach: 0.32,
    palette: ['#FED78C', '#F2A03D', '#E8623E', '#FED78C', '#F2A03D', '#E8623E', '#FED78C', '#F2A03D'],
    thread: '#E8623E',
  },
  {
    id: 'heart',
    name: 'Сердце',
    shape: 'ровный шов',
    intro: 'Веди нитку по контуру',
    points: [
      [0.5, 0.975],
      [0.295, 0.715],
      [0.051, 0.484],
      [0, 0.17],
      [0.28, 0.025],
      [0.5, 0.25],
      [0.72, 0.025],
      [1, 0.17],
      [0.949, 0.484],
      [0.705, 0.715],
    ],
    solution: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    reach: 0.376,
    palette: ['#E8623E', '#E8623E', '#F2A03D', '#F2A03D', '#E8623E', '#E8623E', '#F2A03D', '#F2A03D', '#E8623E', '#F2A03D'],
    thread: '#E8623E',
  },
  {
    id: 'star',
    name: 'Звезда',
    shape: 'пять лучей',
    intro: 'Обойди звезду по контуру',
    points: [
      [0.5, 0.06],
      [0.606, 0.354],
      [0.918, 0.364],
      [0.671, 0.556],
      [0.759, 0.856],
      [0.5, 0.68],
      [0.241, 0.856],
      [0.329, 0.556],
      [0.082, 0.364],
      [0.394, 0.354],
    ],
    solution: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9],
    reach: 0.35,
    palette: ['#FED78C', '#E8623E', '#F2A03D', '#FED78C', '#E8623E', '#F2A03D', '#FED78C', '#E8623E', '#F2A03D', '#FED78C'],
    thread: '#E8623E',
  },
  {
    id: 'spiral',
    name: 'Спираль',
    shape: 'хитрый узел',
    intro: 'Смотри, куда дойдёшь',
    points: [
      [1, 0.443],
      [0.864, 0.771],
      [0.553, 0.943],
      [0.206, 0.872],
      [0, 0.585],
      [0.061, 0.238],
      [0.36, 0.057],
      [0.683, 0.187],
      [0.739, 0.527],
      [0.454, 0.711],
      [0.225, 0.475],
    ],
    solution: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
    reach: 0.398,
    palette: ['#6260C6', '#4A55A2', '#41A0A0', '#6260C6', '#4A55A2', '#41A0A0', '#6260C6', '#4A55A2', '#41A0A0', '#6260C6', '#4A55A2'],
    thread: '#6260C6',
  },
  {
    id: 'snowflake',
    name: 'Снежинка',
    shape: 'шесть лучей',
    intro: 'Шесть лучей, одна нитка',
    points: [
      [0.5, 0.04],
      [0.4, 0.327],
      [0.102, 0.27],
      [0.3, 0.5],
      [0.102, 0.73],
      [0.4, 0.673],
      [0.5, 0.96],
      [0.6, 0.673],
      [0.898, 0.73],
      [0.7, 0.5],
      [0.898, 0.27],
      [0.6, 0.327],
    ],
    solution: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11],
    reach: 0.34,
    palette: ['#7FC8A9', '#41A0A0', '#6260C6', '#7FC8A9', '#41A0A0', '#6260C6', '#7FC8A9', '#41A0A0', '#6260C6', '#7FC8A9', '#41A0A0', '#6260C6'],
    thread: '#41A0A0',
  },
]);

export const SESSION_SECONDS = 150;
export const FIGURES_PER_SESSION = 4;

/** Figures that rotate into a session, after the warm-up arc. */
export const TRACK = Object.freeze(['lightning', 'heart', 'star', 'spiral', 'snowflake']);

export function levelById(id) {
  return LEVELS.find((level) => level.id === id) ?? LEVELS[0];
}

/**
 * The figures for one run. The warm-up is always the arc; the next three come
 * from a rotating window of the track, ordered from the simplest to the
 * hardest, so every replay brings a new mix.
 */
export function sessionLevels(runIndex = 0) {
  const index = Math.abs(Math.floor(Number(runIndex) || 0)) % TRACK.length;
  const picked = [0, 1, 2].map((offset) => levelById(TRACK[(index + offset) % TRACK.length]));
  const ordered = [...picked].sort((a, b) => a.points.length - b.points.length);
  return [levelById('arc'), ...ordered];
}

/** Distance between two normalised points. */
export function distance(a, b) {
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}

/** Longest edge of the authored solution — the basis of `reach`. */
export function longestSolutionEdge(level) {
  let max = 0;
  for (let i = 0; i < level.solution.length - 1; i += 1) {
    const from = level.points[level.solution[i]];
    const to = level.points[level.solution[i + 1]];
    max = Math.max(max, distance(from, to));
  }
  return max;
}
