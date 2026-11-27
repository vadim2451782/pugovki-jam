/**
 * Contest economy — pure functions, no DOM and no storage.
 *
 * A paid attempt costs 10 pushkins. Rewards are paid once, when the run ends,
 * by the number of cleared rounds:
 *
 *   0 rounds → 0
 *   1 round  → 2
 *   2 rounds → 5
 *   3 rounds → 14
 *
 * The table is intentionally top-heavy: a full clear is the only outcome that
 * returns a profit, while one or two rounds soften the loss. At conservative
 * completion rates (95% / 75% / 40%) the expected payout is ~6.6 pushkins, so
 * each attempt leaves ~3.4 pushkins in the programme — a positive sink.
 */

export const ENTRY_COST = 10;
export const START_BALANCE = 50;
export const DEMO_TOPUP = 50;
export const MAX_ROUNDS = 3;

export const REWARD_BY_ROUNDS = Object.freeze([0, 2, 5, 14]);

/** Clamp any input to an integer round count inside 0..3. */
export function roundCount(value) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(MAX_ROUNDS, n));
}

/** Pushkins paid for a run with `cleared` rounds. Always an integer ≥ 0. */
export function rewardFor(cleared) {
  return REWARD_BY_ROUNDS[roundCount(cleared)];
}

export function canStart(balance) {
  return Number.isFinite(Number(balance)) && Math.floor(Number(balance)) >= ENTRY_COST;
}

/**
 * Expected payout under independent per-round completion probabilities.
 * `p1` = chance to clear round 1, `p2` = chance to clear round 2 given that
 * round 1 was cleared, `p3` = chance to clear round 3 given that round 2 was
 * cleared. The function is used by tests and the explanatory note.
 */
export function expectedReward({ p1 = 0.95, p2 = 0.75, p3 = 0.4 } = {}) {
  const a = clampProbability(p1);
  const b = clampProbability(p2);
  const c = clampProbability(p3);
  const exactlyZero = 1 - a;
  const exactlyOne = a * (1 - b);
  const exactlyTwo = a * b * (1 - c);
  const exactlyThree = a * b * c;
  return {
    expected:
      exactlyZero * REWARD_BY_ROUNDS[0] +
      exactlyOne * REWARD_BY_ROUNDS[1] +
      exactlyTwo * REWARD_BY_ROUNDS[2] +
      exactlyThree * REWARD_BY_ROUNDS[3],
    distribution: [exactlyZero, exactlyOne, exactlyTwo, exactlyThree],
  };
}

/** Full report used by the note and the QA economy check. */
export function economyReport(rates = {}) {
  const { expected, distribution } = expectedReward(rates);
  const margin = ENTRY_COST - expected;
  return {
    entry: ENTRY_COST,
    rewards: [...REWARD_BY_ROUNDS],
    rates: { p1: 0.95, p2: 0.75, p3: 0.4, ...rates },
    expected,
    margin,
    marginPercent: ENTRY_COST ? (margin / ENTRY_COST) * 100 : 0,
    distribution,
  };
}

function clampProbability(value) {
  const n = Number(value);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(1, n));
}
