/**
 * Puzzle rules for «Нитка».
 *
 * A level is a set of points and a maximum thread length. The player builds a
 * path: every point exactly once, each new point must be reachable from the
 * last one. The engine also knows whether the current path can still be
 * finished — the same memoised search powers the "тупик" hint and the hint
 * button, and it is covered by unit tests.
 *
 * No DOM, no canvas: it runs identically in the browser and in Node.
 */

/** Build the adjacency list for the given points and reach. */
export function buildEdges(points, reach) {
  const edges = points.map(() => []);
  for (let i = 0; i < points.length; i += 1) {
    for (let j = i + 1; j < points.length; j += 1) {
      const dx = points[i][0] - points[j][0];
      const dy = points[i][1] - points[j][1];
      if (Math.hypot(dx, dy) <= reach + 1e-9) {
        edges[i].push(j);
        edges[j].push(i);
      }
    }
  }
  return edges;
}

export function createPuzzle(level) {
  const points = level.points.map(([x, y]) => [x, y]);
  const count = points.length;
  const edges = buildEdges(points, level.reach);
  const fullMask = count >= 31 ? -1 : (1 << count) - 1;
  const memo = new Map();

  let path = [];
  let solved = false;
  let moves = 0;

  function maskOf(indices) {
    let mask = 0;
    for (const index of indices) mask |= 1 << index;
    return mask;
  }

  /** Can the remaining points still be visited from `last`? Memoised DFS. */
  function canComplete(mask, last) {
    if (mask === fullMask) return true;
    const key = mask * count + last;
    const cached = memo.get(key);
    if (cached !== undefined) return cached;
    let result = false;
    for (const next of edges[last]) {
      if (mask & (1 << next)) continue;
      if (canComplete(mask | (1 << next), next)) {
        result = true;
        break;
      }
    }
    memo.set(key, result);
    return result;
  }

  function reset() {
    path = [];
    solved = false;
    moves = 0;
  }

  function start(index) {
    if (solved) return false;
    const i = Math.floor(Number(index));
    if (!Number.isSafeInteger(i) || i < 0 || i >= count) return false;
    path = [i];
    solved = count === 1;
    moves = 1;
    return true;
  }

  function extend(index) {
    if (solved || path.length === 0) return false;
    const i = Math.floor(Number(index));
    if (!Number.isSafeInteger(i) || i < 0 || i >= count) return false;
    if (path.includes(i)) return false;
    const last = path[path.length - 1];
    if (!edges[last].includes(i)) return false;
    path.push(i);
    moves += 1;
    if (path.length === count) solved = true;
    return true;
  }

  /** Drag back to an earlier button: drop everything after it. */
  function undoTo(index) {
    const i = path.indexOf(Math.floor(Number(index)));
    if (i < 0 || i === path.length - 1) return false;
    path = path.slice(0, i + 1);
    solved = false;
    return true;
  }

  function resetTo(index) {
    return start(index);
  }

  function availableMoves() {
    if (solved || path.length === 0) return [];
    const last = path[path.length - 1];
    const used = new Set(path);
    return edges[last].filter((next) => !used.has(next));
  }

  /** Moves that keep the puzzle solvable — used for the hint ring. */
  function safeMoves() {
    if (solved) return [];
    if (path.length === 0) return points.map((_, index) => index);
    const last = path[path.length - 1];
    const used = new Set(path);
    const mask = maskOf(path);
    return edges[last].filter((next) => !used.has(next) && canComplete(mask | (1 << next), next));
  }

  function completionExists() {
    if (solved) return true;
    if (path.length === 0) return true;
    return canComplete(maskOf(path), path[path.length - 1]);
  }

  function hint() {
    const movesSafe = safeMoves();
    return movesSafe.length ? movesSafe[0] : null;
  }

  return {
    points,
    edges,
    count,
    start,
    extend,
    undoTo,
    resetTo,
    reset,
    availableMoves,
    safeMoves,
    completionExists,
    hint,
    get path() {
      return path;
    },
    get visited() {
      return path;
    },
    get last() {
      return path.length ? path[path.length - 1] : null;
    },
    get solved() {
      return solved;
    },
    get deadEnd() {
      return !solved && path.length > 0 && !completionExists();
    },
    get progress() {
      return count ? path.length / count : 0;
    },
    get stats() {
      return { length: path.length, moves, solved };
    },
  };
}
