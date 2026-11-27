/**
 * Economy of «Нитка» — pure functions, no DOM and no storage.
 *
 * A paid attempt costs 10 pushkins and lasts at most two and a half minutes:
 * the warm-up arc plus three figures, and the reward depends on how many were
 * sewn in time.
 *
 *   0 figures →  0
 *   1 figure  →  2
 *   2 figures →  4
 *   3 figures →  7
 *   4 figures → 12
 *
 * The top tier pays 12, i.e. more than the entry, but only for a full clear
 * inside the time limit. Estimates used in the explanatory note (P1, P2|P1,
 * P3|P2, P4|P3):
 *
 *   conservative  95 % / 75 % / 55 % / 35 %  → 5.19 (margin 4.81, 48 %)
 *   strong        99 % / 88 % / 70 % / 45 %  → 6.92 (margin 3.08, 31 %)
 *
 * The preview panel that shows the target figure is part of these numbers: it
 * makes the shape readable, so completion is higher than in the first release,
 * and the reward ladder was raised accordingly. The time limit stays the only
 * real fail lever; a daily attempt limit is still recommended in production.
 */

export const ENTRY_COST = 10;
export const START_BALANCE = 50;
export const DEMO_TOPUP = 50;
export const FIGURES = 4;
export const SESSION_SECONDS = 150;

export const REWARD_BY_FIGURES = Object.freeze([0, 2, 4, 7, 12]);

export function figuresCleared(value) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(FIGURES, n));
}

export function rewardForFigures(cleared) {
  return REWARD_BY_FIGURES[figuresCleared(cleared)];
}

export function canStart(balance) {
  return Number.isFinite(Number(balance)) && Math.floor(Number(balance)) >= ENTRY_COST;
}

/** Expected payout for per-figure completion probabilities. */
export function expectedReward({ p1 = 0.95, p2 = 0.75, p3 = 0.55, p4 = 0.35 } = {}) {
  const a = clamp(p1);
  const b = clamp(p2);
  const c = clamp(p3);
  const d = clamp(p4);
  const distribution = [
    1 - a,
    a * (1 - b),
    a * b * (1 - c),
    a * b * c * (1 - d),
    a * b * c * d,
  ];
  const expected = distribution.reduce((sum, share, index) => sum + share * REWARD_BY_FIGURES[index], 0);
  return { expected: Math.round(expected * 100) / 100, distribution };
}

export function economyReport(rates = {}) {
  const { expected, distribution } = expectedReward(rates);
  const margin = ENTRY_COST - expected;
  return {
    entry: ENTRY_COST,
    seconds: SESSION_SECONDS,
    rewards: [...REWARD_BY_FIGURES],
    rates: { p1: 0.95, p2: 0.75, p3: 0.55, p4: 0.35, ...rates },
    distribution,
    expected,
    margin: Math.round(margin * 100) / 100,
    marginPercent: Math.round((margin / ENTRY_COST) * 1000) / 10,
  };
}

function clamp(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}
