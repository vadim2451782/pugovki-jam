/**
 * Local save for «Нитка». Balance, best result, run guard and settings.
 *
 * Same contract as the other contest entries: `beginRun` charges the entry
 * once and refuses a second run while one is open; `settleRun` pays at most
 * once per run, so a double click or a stale result screen can never produce a
 * free attempt or a double reward. No network, no purchases.
 */
import { ENTRY_COST, DEMO_TOPUP, START_BALANCE, FIGURES, rewardForFigures } from './thread-economy.js';

export const STORAGE_KEY = 'pugovki.thread.save.v1';
export const SAVE_VERSION = 1;

export function createDefaultState() {
  return {
    version: SAVE_VERSION,
    balance: START_BALANCE,
    stats: {
      runs: 0,
      totalReward: 0,
      bestFigures: 0,
      bestTime: 0,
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
      bestFigures: int(stats.bestFigures, 0, 0, FIGURES),
      bestTime: int(stats.bestTime, 0),
      demoTopUps: int(stats.demoTopUps, 0),
    },
    settings: {
      sound: settings.sound !== false,
      tutorialSeen: settings.tutorialSeen === true,
    },
    activeRun: null,
  };
}

export class ThreadStore {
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

  beginRun(now = Date.now()) {
    if (this.state.activeRun) return null;
    if (this.state.balance < ENTRY_COST) return null;
    const run = {
      id: `thread-${now}-${Math.random().toString(36).slice(2, 7)}`,
      startedAt: now,
      balanceBefore: this.state.balance,
      settled: false,
    };
    this.state.balance -= ENTRY_COST;
    this.state.activeRun = run;
    this.write();
    return { ...run };
  }

  settleRun(cleared, seconds = 0) {
    const run = this.state.activeRun;
    if (!run || run.settled) return null;
    const figures = int(cleared, 0, 0, FIGURES);
    const spent = int(seconds, 0);
    const reward = rewardForFigures(figures);
    const previousBest = this.state.stats.bestFigures;
    this.state.balance += reward;
    run.settled = true;
    run.figures = figures;
    run.seconds = spent;
    this.state.activeRun = null;
    this.state.stats.runs += 1;
    this.state.stats.totalReward += reward;
    this.state.stats.bestFigures = Math.max(this.state.stats.bestFigures, figures);
    if (figures > 0) {
      this.state.stats.bestTime = this.state.stats.bestTime
        ? Math.min(this.state.stats.bestTime, spent)
        : spent;
    }
    this.write();
    return {
      runId: run.id,
      figures,
      seconds: spent,
      reward,
      balanceBefore: run.balanceBefore,
      balance: this.state.balance,
      isBest: figures > previousBest,
    };
  }

  abandonRun() {
    if (!this.state.activeRun) return false;
    this.state.activeRun = null;
    this.write();
    return true;
  }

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
