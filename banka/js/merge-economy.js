/**
 * Economy of «Банка пуговиц» — pure functions, no DOM and no storage.
 *
 * A paid attempt costs 10 pushkins. The reward depends only on the run score:
 *
 *   score < 200          →  0
 *   200 … 449            →  3
 *   450 … 699            →  7
 *   700 and more         → 18
 *
 * Why these numbers: 600 headless runs (tools/merge-balance.mjs, stored in
 * docs/merge-balance.json) give two different player profiles.
 *
 *   taps at random     7.0 % / 67.0 % / 25.7 % / 0.3 %  → 3.87 pushkins
 *   taps on a twin     0.3 % / 44.3 % / 47.3 % / 8.0 %  → 6.08 pushkins
 *
 * Both are below the 10-pushkin entry, so an attempt always leaves the
 * programme in the black: the margin is 6.13 (61 %) for a casual player and
 * 3.92 (39 %) for a strong one. The top tier pays 18, i.e. more than the entry:
 * a good run is the only outcome that returns a profit, which is what keeps
 * the game worth replaying. A daily attempt limit is still recommended in
 * production — see MERGE_GAME.md.
 */

export const ENTRY_COST = 10;
export const START_BALANCE = 50;
export const DEMO_TOPUP = 50;

export const SCORE_THRESHOLDS = Object.freeze([200, 450, 700]);
export const REWARD_BY_TIER = Object.freeze([0, 3, 7, 18]);

/** 0..3 — index of the reward tier for a score. */
export function tierForScore(score) {
  const value = Math.max(0, Math.floor(Number(score) || 0));
  if (value >= SCORE_THRESHOLDS[2]) return 3;
  if (value >= SCORE_THRESHOLDS[1]) return 2;
  if (value >= SCORE_THRESHOLDS[0]) return 1;
  return 0;
}

/** Pushkins paid for a run score. Always one of [0, 3, 7, 18]. */
export function rewardForScore(score) {
  return REWARD_BY_TIER[tierForScore(score)];
}

/** The next tier the player has not reached yet, for the HUD hint. */
export function nextThreshold(score) {
  const tier = tierForScore(score);
  if (tier >= 3) return null;
  return {
    score: SCORE_THRESHOLDS[tier],
    reward: REWARD_BY_TIER[tier + 1],
  };
}

export function canStart(balance) {
  return Number.isFinite(Number(balance)) && Math.floor(Number(balance)) >= ENTRY_COST;
}

/**
 * Expected payout for a tier distribution (chances in percent for tiers 0..3).
 * Used by unit tests and the explanatory note; the defaults are the measured
 * numbers for a casual player.
 */
export function economyReport(distribution = [7, 67, 25.7, 0.3]) {
  const shares = distribution.map((value) => Math.max(0, Number(value) || 0));
  const total = shares.reduce((sum, value) => sum + value, 0) || 1;
  const probabilities = shares.map((value) => value / total);
  const expected = probabilities.reduce((sum, probability, index) => sum + probability * REWARD_BY_TIER[index], 0);
  const margin = ENTRY_COST - expected;
  return {
    entry: ENTRY_COST,
    thresholds: [...SCORE_THRESHOLDS],
    rewards: [...REWARD_BY_TIER],
    distribution: probabilities,
    expected: Math.round(expected * 100) / 100,
    margin: Math.round(margin * 100) / 100,
    marginPercent: Math.round((margin / ENTRY_COST) * 1000) / 10,
  };
}
