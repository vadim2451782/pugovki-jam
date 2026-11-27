/**
 * Game rules for «Банка пуговиц»: drops, merges, score and overflow.
 *
 * The module is DOM-free and runs identically in the browser and in Node, so
 * the whole balance and every edge case can be tested headless.
 *
 * Construction:
 *   const game = createGame({ width: jarWidth, height: jarHeight, corner: 46 });
 *   game.drop(x);
 *   for (;;) game.update(1 / 120) → events [{ type: 'merge', ... }]
 */
import { createWorld } from './merge-physics.js';
import { LEVELS, MAX_LEVEL, pickSpawnLevel, pointsForMerge, GOLDEN_BURST_POINTS } from './merge-levels.js';

export const RULES = Object.freeze({
  fixedStep: 1 / 120,
  maxFrameTime: 0.05,
  /** Distance under which two equal buttons count as touching. */
  contactSlop: 0.9,
  /** A settled button above this line for `overflowTime` seconds ends the run. */
  overflowLine: 74,
  overflowTime: 1.8,
  /** Velocity kept by the merged button (a soft nudge, no rocket). */
  mergeVelocity: 0.28,
  maxBodies: 96,
});

export function createGame(options = {}) {
  const {
    width = 320,
    height = 420,
    corner = 46,
    random = Math.random,
    lineY = RULES.overflowLine,
    physics = undefined,
  } = options;

  const world = createWorld({ width, height, corner, physics });
  const events = [];

  let score = 0;
  let maxLevelReached = 0;
  let nextLevel = pickSpawnLevel(random);
  let gameOver = false;
  let overflow = 0;
  let merges = 0;
  let drops = 0;
  let elapsed = 0;
  let lastMergeLevel = -1;
  let pendingOver = false;

  function reset() {
    world.clear();
    score = 0;
    maxLevelReached = 0;
    nextLevel = pickSpawnLevel(random);
    gameOver = false;
    overflow = 0;
    merges = 0;
    drops = 0;
    elapsed = 0;
    lastMergeLevel = -1;
    pendingOver = false;
    events.length = 0;
  }

  function radiusOf(level) {
    return LEVELS[Math.max(0, Math.min(MAX_LEVEL, level))].r;
  }

  /** Drop the current button at `x`. Returns the created body or null. */
  function drop(x) {
    if (gameOver) return null;
    if (world.bodies.length >= RULES.maxBodies) return null;
    const level = nextLevel;
    const r = radiusOf(level);
    const clampX = Math.max(r + 1, Math.min(world.width - r - 1, Number(x) || world.width / 2));
    const body = world.add({
      level,
      x: clampX,
      y: -r - 2,
      r,
      vy: 40,
      angle: (random() - 0.5) * 0.9,
    });
    nextLevel = pickSpawnLevel(random);
    drops += 1;
    events.push({ type: 'drop', level, x: clampX });
    return body;
  }

  function isTouching(a, b) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    return Math.hypot(dx, dy) <= a.r + b.r + RULES.contactSlop;
  }

  /** Merge every touching equal pair once. New buttons join the pile next step. */
  function resolveMerges() {
    if (world.bodies.length < 2) return;
    const used = new Set();
    const pairs = [];
    for (let i = 0; i < world.bodies.length; i += 1) {
      const a = world.bodies[i];
      if (used.has(a.id)) continue;
      for (let j = i + 1; j < world.bodies.length; j += 1) {
        const b = world.bodies[j];
        if (used.has(b.id) || a.level !== b.level) continue;
        if (!isTouching(a, b)) continue;
        used.add(a.id);
        used.add(b.id);
        pairs.push([a, b]);
        break;
      }
    }

    for (const [a, b] of pairs) {
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      const vx = (a.vx + b.vx) * RULES.mergeVelocity;
      const vy = (a.vy + b.vy) * RULES.mergeVelocity;
      const level = a.level;
      const entered = a.entered || b.entered;
      world.remove(a);
      world.remove(b);
      merges += 1;

      if (level >= MAX_LEVEL) {
        score += GOLDEN_BURST_POINTS;
        events.push({ type: 'golden', level, x, y, points: GOLDEN_BURST_POINTS });
        continue;
      }

      const next = level + 1;
      const r = radiusOf(next);
      const body = world.add({
        level: next,
        x,
        y,
        r,
        vx,
        vy,
        angle: a.angle,
      });
      body.entered = entered;
      maxLevelReached = Math.max(maxLevelReached, next);
      const points = pointsForMerge(next);
      score += points;
      events.push({ type: 'merge', level: next, x, y, points });
      lastMergeLevel = next;
    }
  }

  function resolveOverflow(dt) {
    const line = lineY;
    let above = false;
    for (const body of world.bodies) {
      body.age = (body.age || 0) + dt;
      // A button has to exist for a moment before it can trigger the end:
      // otherwise the one that is still falling past the line would lose the
      // run instantly, and a button dropped onto a full jar would never be
      // counted at all.
      if (!body.entered && body.age > 0.35) body.entered = true;
      if (body.entered && body.y - body.r < line) above = true;
    }
    if (above && !gameOver) {
      overflow = Math.min(RULES.overflowTime, overflow + dt);
      if (overflow >= RULES.overflowTime) {
        gameOver = true;
        events.push({ type: 'over', score, maxLevel: maxLevelReached });
      }
    } else {
      overflow = Math.max(0, overflow - dt * 2.4);
    }
  }

  /** Advance the simulation by one fixed step and return what happened. */
  function update(dt) {
    events.length = 0;
    if (pendingOver) {
      pendingOver = false;
      events.push({ type: 'over', score, maxLevel: maxLevelReached });
      return events;
    }
    if (gameOver) return events;
    const step = Math.max(1 / 1000, Math.min(RULES.maxFrameTime, Number(dt) || RULES.fixedStep));
    elapsed += step;
    world.step(step);
    resolveMerges();
    resolveOverflow(step);
    return events;
  }

  return {
    world,
    reset,
    drop,
    update,
    get bodies() {
      return world.bodies;
    },
    get score() {
      return score;
    },
    get maxLevel() {
      return maxLevelReached;
    },
    get nextLevel() {
      return nextLevel;
    },
    get gameOver() {
      return gameOver;
    },
    get overflow() {
      return Math.min(1, overflow / RULES.overflowTime);
    },
    get stats() {
      return { score, merges, drops, maxLevel: maxLevelReached, elapsed, lastMergeLevel };
    },
    get width() {
      return world.width;
    },
    get height() {
      return world.height;
    },
    /** QA only: end the run as if the jar had overflowed. */
    debugOverflow() {
      if (gameOver) return;
      gameOver = true;
      overflow = RULES.overflowTime;
      pendingOver = true;
    },
    /** QA only: overwrite the score for reward-tier checks. */
    debugSetScore(value) {
      const next = Math.floor(Number(value));
      if (Number.isFinite(next)) score = Math.max(0, next);
    },
    debugAddScore(value) {
      const add = Math.floor(Number(value));
      if (Number.isFinite(add)) score = Math.max(0, score + add);
    },
    /** QA only: force which button the dropper holds (deterministic tests). */
    debugSetNextLevel(level) {
      const next = Math.floor(Number(level));
      if (Number.isFinite(next)) nextLevel = Math.max(0, Math.min(3, next));
    },
  };
}
