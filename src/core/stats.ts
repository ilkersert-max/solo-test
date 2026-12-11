/**
 * Lifetime gameplay statistics.
 *
 * These counters feed achievements and (later) balance/analytics work. They
 * are stored locally only; nothing leaves the device today.
 */

export interface LifetimeStats {
  gamesStarted: number;
  moves: number;
  captures: number;
  bestCombo: number;
  jokersUsed: number;
  chaosSurvived: number;
  chaosBlocked: number;
  chaosReversed: number;
  undos: number;
  wins: number;
  perfectClears: number;
  dailyWins: number;
  coinsEarned: number;
  coinsSpent: number;
  shopPurchases: number;
  adsWatched: number;
}

const STORAGE_KEY = 'solo-test-stats-v1';

function defaultStats(): LifetimeStats {
  return {
    gamesStarted: 0,
    moves: 0,
    captures: 0,
    bestCombo: 0,
    jokersUsed: 0,
    chaosSurvived: 0,
    chaosBlocked: 0,
    chaosReversed: 0,
    undos: 0,
    wins: 0,
    perfectClears: 0,
    dailyWins: 0,
    coinsEarned: 0,
    coinsSpent: 0,
    shopPurchases: 0,
    adsWatched: 0,
  };
}

function safeCount(value: unknown): number {
  const n = Math.floor(Number(value) || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class StatsStore {
  private stats: LifetimeStats;
  private storage: Storage | null;

  constructor(storage: Storage | null = safeStorage()) {
    this.storage = storage;
    this.stats = this.load();
  }

  private load(): LifetimeStats {
    const stats = defaultStats();
    if (!this.storage) return stats;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return stats;
      const parsed = JSON.parse(raw) as Partial<LifetimeStats>;
      (Object.keys(stats) as Array<keyof LifetimeStats>).forEach(key => {
        stats[key] = safeCount(parsed[key]);
      });
    } catch {
      // Corrupt stats fall back to zero; achievements simply re-unlock.
    }
    return stats;
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.stats));
    } catch {
      // Keep in-memory counters usable when storage is unavailable.
    }
  }

  bump(key: keyof LifetimeStats, by = 1): void {
    const amount = Math.max(0, Math.floor(by));
    if (amount === 0) return;
    this.stats[key] += amount;
    this.save();
  }

  recordCombo(streak: number): void {
    const safe = Math.max(0, Math.floor(streak));
    if (safe > this.stats.bestCombo) {
      this.stats.bestCombo = safe;
      this.save();
    }
  }

  snapshot(): LifetimeStats {
    return { ...this.stats };
  }
}
