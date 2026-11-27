/**
 * Local save for «Банка пуговиц». Balance, best result, run guard and settings.
 * No network, no purchases: the contest prototype keeps everything on the
 * device so it opens from a ZIP and works offline.
 *
 * The payment guard is the important part. `beginRun` charges the entry once
 * and refuses a second run while one is open; `settleRun` pays at most once
 * per run, so a double click, a repeated render or a stale result screen can
 * never produce a free attempt or a double reward.
 */
import { ENTRY_COST, DEMO_TOPUP, START_BALANCE, rewardForScore } from './merge-economy.js';

export const STORAGE_KEY = 'pugovki.merge.save.v1';
export const SAVE_VERSION = 1;

export function createDefaultState() {
  return {
    version: SAVE_VERSION,
    balance: START_BALANCE,
    stats: {
      runs: 0,
      totalReward: 0,
      bestScore: 0,
      bestLevel: 0,
      demoTopUps: 0,
    },
    settings: {
      sound: true,
      tutorialSeen: false,
    },
    activeRun: null,
  };
}

function safeLocalStorage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

function int(value, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = Math.floor(Number(value));
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/** Normalise any parsed object; a run left over from another page is dropped. */
export function normalizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;
  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  return {
    version: SAVE_VERSION,
    balance: int(raw.balance, base.balance, 0),
    stats: {
      runs: int(stats.runs, 0),
      totalReward: int(stats.totalReward, 0),
      bestScore: int(stats.bestScore, 0),
      bestLevel: int(stats.bestLevel, 0, 0, 8),
      demoTopUps: int(stats.demoTopUps, 0),
    },
    settings: {
      sound: settings.sound !== false,
      tutorialSeen: settings.tutorialSeen === true,
    },
    activeRun: null,
  };
}

export class MergeStore {
  constructor(storage = safeLocalStorage()) {
    this.storage = storage;
    this.state = this.read();
  }

  read() {
    if (!this.storage) return createDefaultState();
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return createDefaultState();
      return normalizeState(JSON.parse(raw));
    } catch {
      return createDefaultState();
    }
  }

  write() {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      /* private mode / quota — the in-memory state still works */
    }
  }

  get balance() {
    return this.state.balance;
  }

  get settings() {
    return this.state.settings;
  }

  get stats() {
    return this.state.stats;
  }

  get hasActiveRun() {
    return Boolean(this.state.activeRun);
  }

  get canPlay() {
    return !this.state.activeRun && this.state.balance >= ENTRY_COST;
  }

  /** Charge the entry and open a run. Returns null when it is not possible. */
  beginRun(now = Date.now()) {
    if (this.state.activeRun) return null;
    if (this.state.balance < ENTRY_COST) return null;
    const run = {
      id: `merge-${now}-${Math.random().toString(36).slice(2, 7)}`,
      startedAt: now,
      balanceBefore: this.state.balance,
      settled: false,
    };
    this.state.balance -= ENTRY_COST;
    this.state.activeRun = run;
    this.write();
    return { ...run };
  }

  /** Pay the run exactly once. A second call changes nothing and returns null. */
  settleRun(score, maxLevel = 0) {
    const run = this.state.activeRun;
    if (!run || run.settled) return null;
    const safeScore = int(score, 0);
    const safeLevel = int(maxLevel, 0, 0, 8);
    const reward = rewardForScore(safeScore);
    const previousBest = this.state.stats.bestScore;
    this.state.balance += reward;
    run.settled = true;
    run.score = safeScore;
    run.maxLevel = safeLevel;
    this.state.activeRun = null;
    this.state.stats.runs += 1;
    this.state.stats.totalReward += reward;
    this.state.stats.bestScore = Math.max(this.state.stats.bestScore, safeScore);
    this.state.stats.bestLevel = Math.max(this.state.stats.bestLevel, safeLevel);
    this.write();
    return {
      runId: run.id,
      score: safeScore,
      maxLevel: safeLevel,
      reward,
      balanceBefore: run.balanceBefore,
      balance: this.state.balance,
      isBest: safeScore > previousBest,
    };
  }

  /** Leave a paid run without a result: no refund, no reward. */
  abandonRun() {
    if (!this.state.activeRun) return false;
    this.state.activeRun = null;
    this.write();
    return true;
  }

  /** Demo only: in production the loyalty programme tops the wallet up. */
  topUpDemo(amount = DEMO_TOPUP) {
    const add = int(amount, DEMO_TOPUP, 1, 1000);
    this.state.balance += add;
    this.state.stats.demoTopUps += 1;
    this.write();
    return this.state.balance;
  }

  setSound(on) {
    this.state.settings.sound = on !== false;
    this.write();
    return this.state.settings.sound;
  }

  markTutorialSeen() {
    if (this.state.settings.tutorialSeen) return;
    this.state.settings.tutorialSeen = true;
    this.write();
  }

  reset() {
    this.state = createDefaultState();
    this.write();
    return this.state;
  }
}
