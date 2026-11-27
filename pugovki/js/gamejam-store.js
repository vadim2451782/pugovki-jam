/**
 * Local contest save. Small on purpose: balance, run guard, stats and settings.
 * No network, no purchases, no real loyalty API — the contest prototype keeps
 * everything on the device so it can be opened from a ZIP without a backend.
 */
import { ENTRY_COST, DEMO_TOPUP, START_BALANCE, MAX_ROUNDS, rewardFor } from './gamejam-economy.js';

export const STORAGE_KEY = 'pugovki.gamejam.save.v1';
export const SAVE_VERSION = 1;

export function createDefaultState() {
  return {
    version: SAVE_VERSION,
    balance: START_BALANCE,
    stats: {
      runs: 0,
      totalReward: 0,
      bestRounds: 0,
      bestScore: 0,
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

function number(value, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function int(value, fallback = 0, min = 0, max = Number.MAX_SAFE_INTEGER) {
  const n = Math.floor(number(value, fallback));
  return Math.max(min, Math.min(max, n));
}

/** Normalise any parsed object. A run left over from a previous page is dropped. */
export function normalizeState(raw) {
  const base = createDefaultState();
  if (!raw || typeof raw !== 'object') return base;
  const stats = raw.stats && typeof raw.stats === 'object' ? raw.stats : {};
  const settings = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  return {
    version: SAVE_VERSION,
    balance: int(raw.balance, base.balance, 0),
    stats: {
      runs: int(stats.runs, 0, 0),
      totalReward: int(stats.totalReward, 0, 0),
      bestRounds: int(stats.bestRounds, 0, 0, MAX_ROUNDS),
      bestScore: int(stats.bestScore, 0, 0),
      demoTopUps: int(stats.demoTopUps, 0, 0),
    },
    settings: {
      sound: settings.sound !== false,
      tutorialSeen: settings.tutorialSeen === true,
    },
    activeRun: null,
  };
}

export class GamejamStore {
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
      // activeRun is deliberately persisted too: a refresh loses the attempt
      // (the entry was already charged), and the result cannot be paid twice.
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

  get hasActiveRun() {
    return Boolean(this.state.activeRun);
  }

  /**
   * Charge the entry and open a run. Returns null when the balance is short or
   * another run is already active, so the caller never starts a free session.
   */
  beginRun(now = Date.now()) {
    if (this.state.balance < ENTRY_COST || this.state.activeRun) return null;
    const run = {
      id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
      startedAt: now,
      balanceBefore: this.state.balance,
      settled: false,
    };
    this.state.balance -= ENTRY_COST;
    this.state.activeRun = run;
    this.write();
    return { ...run };
  }

  /**
   * Pay the run exactly once. A second call (double click, repeated render,
   * stale result screen) returns null and changes nothing.
   */
  settleRun(cleared, score) {
    const run = this.state.activeRun;
    if (!run || run.settled) return null;
    const rounds = Math.max(0, Math.min(MAX_ROUNDS, Math.floor(number(cleared, 0))));
    const safeScore = int(score, 0, 0);
    const reward = rewardFor(rounds);
    this.state.balance += reward;
    run.settled = true;
    run.cleared = rounds;
    run.score = safeScore;
    this.state.activeRun = null;
    this.state.stats.runs += 1;
    this.state.stats.totalReward += reward;
    this.state.stats.bestRounds = Math.max(this.state.stats.bestRounds, rounds);
    this.state.stats.bestScore = Math.max(this.state.stats.bestScore, safeScore);
    this.write();
    return {
      runId: run.id,
      cleared: rounds,
      score: safeScore,
      reward,
      balanceBefore: run.balanceBefore,
      balance: this.state.balance,
    };
  }

  /** Leave a run without a result (pause → exit, or a dead tab). No refund. */
  abandonRun() {
    if (!this.state.activeRun) return false;
    this.state.activeRun = null;
    this.write();
    return true;
  }

  /** Demo only: the real programme tops the wallet up, not the game. */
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

  /** Developer/QA reset, never shown in the normal menu flow. */
  reset() {
    this.state = createDefaultState();
    this.write();
    return this.state;
  }
}
