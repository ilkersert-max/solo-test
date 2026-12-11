/**
 * Achievements ("Başarımlar").
 *
 * Definitions are pure functions over lifetime stats + meta context, so new
 * achievements are data-only additions. Unlock timestamps persist locally.
 */

import type { LifetimeStats } from './stats';

export interface AchievementContext {
  totalStars: number;
  totalBestScore: number;
  playerLevel: number;
  dailyStreak: number;
  dailyWins: number;
}

export interface AchievementDefinition {
  id: string;
  icon: string;
  nameKey: string;
  descriptionKey: string;
  /** Current progress and the value required to unlock. */
  progress: (stats: LifetimeStats, context: AchievementContext) => { current: number; target: number };
}

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'first-steps',
    icon: '👣',
    nameKey: 'achievement.first-steps.name',
    descriptionKey: 'achievement.first-steps.description',
    progress: stats => ({ current: stats.gamesStarted, target: 1 }),
  },
  {
    id: 'first-win',
    icon: '🏆',
    nameKey: 'achievement.first-win.name',
    descriptionKey: 'achievement.first-win.description',
    progress: stats => ({ current: stats.wins, target: 1 }),
  },
  {
    id: 'one-peg',
    icon: '🎯',
    nameKey: 'achievement.one-peg.name',
    descriptionKey: 'achievement.one-peg.description',
    progress: stats => ({ current: stats.perfectClears, target: 1 }),
  },
  {
    id: 'star-collector',
    icon: '⭐',
    nameKey: 'achievement.star-collector.name',
    descriptionKey: 'achievement.star-collector.description',
    progress: (_stats, ctx) => ({ current: ctx.totalStars, target: 24 }),
  },
  {
    id: 'star-master',
    icon: '🌟',
    nameKey: 'achievement.star-master.name',
    descriptionKey: 'achievement.star-master.description',
    progress: (_stats, ctx) => ({ current: ctx.totalStars, target: 72 }),
  },
  {
    id: 'score-hunter',
    icon: '🏅',
    nameKey: 'achievement.score-hunter.name',
    descriptionKey: 'achievement.score-hunter.description',
    progress: (_stats, ctx) => ({ current: ctx.totalBestScore, target: 10000 }),
  },
  {
    id: 'level-five',
    icon: '🎖️',
    nameKey: 'achievement.level-five.name',
    descriptionKey: 'achievement.level-five.description',
    progress: (_stats, ctx) => ({ current: ctx.playerLevel, target: 5 }),
  },
  {
    id: 'combo-master',
    icon: '🔥',
    nameKey: 'achievement.combo-master.name',
    descriptionKey: 'achievement.combo-master.description',
    progress: stats => ({ current: stats.bestCombo, target: 8 }),
  },
  {
    id: 'joker-friend',
    icon: '🃏',
    nameKey: 'achievement.joker-friend.name',
    descriptionKey: 'achievement.joker-friend.description',
    progress: stats => ({ current: stats.jokersUsed, target: 10 }),
  },
  {
    id: 'chaos-proof',
    icon: '🌪️',
    nameKey: 'achievement.chaos-proof.name',
    descriptionKey: 'achievement.chaos-proof.description',
    progress: stats => ({ current: stats.chaosSurvived, target: 25 }),
  },
  {
    id: 'shield-lord',
    icon: '🛡️',
    nameKey: 'achievement.shield-lord.name',
    descriptionKey: 'achievement.shield-lord.description',
    progress: stats => ({ current: stats.chaosBlocked, target: 5 }),
  },
  {
    id: 'reverse-hero',
    icon: '🔄',
    nameKey: 'achievement.reverse-hero.name',
    descriptionKey: 'achievement.reverse-hero.description',
    progress: stats => ({ current: stats.chaosReversed, target: 3 }),
  },
  {
    id: 'daily-streak-3',
    icon: '📅',
    nameKey: 'achievement.daily-streak-3.name',
    descriptionKey: 'achievement.daily-streak-3.description',
    progress: (stats, ctx) => ({ current: Math.max(ctx.dailyStreak, stats.dailyWins), target: 3 }),
  },
  {
    id: 'rich-peg',
    icon: '🪙',
    nameKey: 'achievement.rich-peg.name',
    descriptionKey: 'achievement.rich-peg.description',
    progress: stats => ({ current: stats.coinsEarned, target: 500 }),
  },
  {
    id: 'shopaholic',
    icon: '🛒',
    nameKey: 'achievement.shopaholic.name',
    descriptionKey: 'achievement.shopaholic.description',
    progress: stats => ({ current: stats.shopPurchases, target: 10 }),
  },
];

const STORAGE_KEY = 'solo-test-achievements-v1';

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class AchievementsStore {
  private unlockedAt = new Map<string, number>();
  private storage: Storage | null;

  constructor(storage: Storage | null = safeStorage()) {
    this.storage = storage;
    this.load();
  }

  private load(): void {
    if (!this.storage) return;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as { unlocked?: Record<string, number> };
      if (parsed.unlocked && typeof parsed.unlocked === 'object') {
        for (const [id, at] of Object.entries(parsed.unlocked)) {
          if (Number.isFinite(at)) this.unlockedAt.set(id, Number(at));
        }
      }
    } catch {
      // Corrupt achievement data resets to an empty set.
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(
        STORAGE_KEY,
        JSON.stringify({ version: 1, unlocked: Object.fromEntries(this.unlockedAt) })
      );
    } catch {
      // In-memory unlocks still work for the session.
    }
  }

  isUnlocked(id: string): boolean {
    return this.unlockedAt.has(id);
  }

  unlockedOn(id: string): number | null {
    return this.unlockedAt.get(id) ?? null;
  }

  get size(): number {
    return this.unlockedAt.size;
  }

  /**
   * Check every definition against current stats/context, persist any new
   * unlocks, and return the definitions unlocked by this call.
   */
  evaluate(
    stats: LifetimeStats,
    context: AchievementContext
  ): AchievementDefinition[] {
    const newly: AchievementDefinition[] = [];
    for (const definition of ACHIEVEMENTS) {
      if (this.unlockedAt.has(definition.id)) continue;
      const { current, target } = definition.progress(stats, context);
      if (target > 0 && current >= target) {
        this.unlockedAt.set(definition.id, Date.now());
        newly.push(definition);
      }
    }
    if (newly.length > 0) this.save();
    return newly;
  }
}
