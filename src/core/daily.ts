/**
 * Daily challenge scenarios.
 *
 * The scenario of the day is derived from the local date, so every player sees
 * the same challenge on the same day without a backend. Results are stored
 * locally and only the first successful run of the day pays the coin bonus.
 */

import type { ChaosEventId } from './chaos';
import { t } from '../i18n';

export type DailyScenarioId =
  | 'mastery'
  | 'speed'
  | 'precision'
  | 'mirror'
  | 'chaos'
  | 'ghost'
  | 'lucky'
  | 'sudden'
  | 'purist';

export interface DailyScenario {
  id: DailyScenarioId;
  nameKey: string;
  icon: string;
  taglineKey: string;
  descriptionKey: string;
  accent: number;
  difficulty: 'Kolay' | 'Orta' | 'Zor' | 'Efsane';
  passLimit: number;
  timeLimit: number | null;
  chaosLevel: number;
  chaosPool: ChaosEventId[];
  allowJokers: boolean;
  mirror: boolean;
  removePegs: number;
  coinBonus: number;
}

const ALL_CHAOS: ChaosEventId[] = [
  'shake',
  'splash',
  'ghost',
  'mirrorJoke',
  'storm',
  'blackhole',
  'luckCut',
  'freeze',
  'gift',
  'tornado',
  'timeThief',
  'pickpocket',
  'coinRain',
  'timeGift',
  'teleport',
  'jokerGift',
];

export const DAILY_SCENARIOS: DailyScenario[] = [
  {
    id: 'mastery',
    nameKey: 'daily.mastery.name',
    icon: '🧠',
    taglineKey: 'daily.mastery.tagline',
    descriptionKey: 'daily.mastery.description',
    accent: 0x7ef9e4,
    difficulty: 'Orta',
    passLimit: 5,
    timeLimit: null,
    chaosLevel: 0,
    chaosPool: [],
    allowJokers: true,
    mirror: false,
    removePegs: 0,
    coinBonus: 12,
  },
  {
    id: 'speed',
    nameKey: 'daily.speed.name',
    icon: '⏱️',
    taglineKey: 'daily.speed.tagline',
    descriptionKey: 'daily.speed.description',
    accent: 0xffb347,
    difficulty: 'Zor',
    passLimit: 5,
    timeLimit: 75,
    chaosLevel: 0,
    chaosPool: [],
    allowJokers: true,
    mirror: false,
    removePegs: 0,
    coinBonus: 16,
  },
  {
    id: 'precision',
    nameKey: 'daily.precision.name',
    icon: '🎯',
    taglineKey: 'daily.precision.tagline',
    descriptionKey: 'daily.precision.description',
    accent: 0xf472b6,
    difficulty: 'Efsane',
    passLimit: 3,
    timeLimit: null,
    chaosLevel: 0,
    chaosPool: [],
    allowJokers: false,
    mirror: false,
    removePegs: 0,
    coinBonus: 22,
  },
  {
    id: 'mirror',
    nameKey: 'daily.mirror.name',
    icon: '🪞',
    taglineKey: 'daily.mirror.tagline',
    descriptionKey: 'daily.mirror.description',
    accent: 0xa78bfa,
    difficulty: 'Zor',
    passLimit: 5,
    timeLimit: null,
    chaosLevel: 1,
    chaosPool: ['mirrorJoke', 'shake', 'ghost'],
    allowJokers: true,
    mirror: true,
    removePegs: 3,
    coinBonus: 18,
  },
  {
    id: 'chaos',
    nameKey: 'daily.chaos.name',
    icon: '🌪️',
    taglineKey: 'daily.chaos.tagline',
    descriptionKey: 'daily.chaos.description',
    accent: 0xff6b6b,
    difficulty: 'Efsane',
    passLimit: 5,
    timeLimit: 120,
    chaosLevel: 3,
    chaosPool: ALL_CHAOS,
    allowJokers: true,
    mirror: false,
    removePegs: 0,
    coinBonus: 24,
  },
  {
    id: 'ghost',
    nameKey: 'daily.ghost.name',
    icon: '👻',
    taglineKey: 'daily.ghost.tagline',
    descriptionKey: 'daily.ghost.description',
    accent: 0x9fe8ff,
    difficulty: 'Orta',
    passLimit: 5,
    timeLimit: null,
    chaosLevel: 1,
    chaosPool: ['ghost', 'splash', 'shake'],
    allowJokers: true,
    mirror: false,
    removePegs: 6,
    coinBonus: 16,
  },
  {
    id: 'lucky',
    nameKey: 'daily.lucky.name',
    icon: '🍀',
    taglineKey: 'daily.lucky.tagline',
    descriptionKey: 'daily.lucky.description',
    accent: 0x4ade80,
    difficulty: 'Kolay',
    passLimit: 5,
    timeLimit: null,
    chaosLevel: 1,
    chaosPool: ['gift', 'splash', 'shake'],
    allowJokers: true,
    mirror: false,
    removePegs: 0,
    coinBonus: 26,
  },
  {
    id: 'sudden',
    nameKey: 'daily.sudden.name',
    icon: '☠️',
    taglineKey: 'daily.sudden.tagline',
    descriptionKey: 'daily.sudden.description',
    accent: 0xff7b7b,
    difficulty: 'Efsane',
    passLimit: 4,
    timeLimit: 90,
    chaosLevel: 2,
    chaosPool: ['timeThief', 'shake', 'freeze', 'pickpocket'],
    allowJokers: true,
    mirror: false,
    removePegs: 0,
    coinBonus: 20,
  },
  {
    id: 'purist',
    nameKey: 'daily.purist.name',
    icon: '🚫',
    taglineKey: 'daily.purist.tagline',
    descriptionKey: 'daily.purist.description',
    accent: 0xfbbf24,
    difficulty: 'Zor',
    passLimit: 5,
    timeLimit: null,
    chaosLevel: 0,
    chaosPool: [],
    allowJokers: false,
    mirror: false,
    removePegs: 0,
    coinBonus: 18,
  },
];

export function scenarioName(s: DailyScenario): string {
  return t(s.nameKey);
}

export function scenarioTagline(s: DailyScenario): string {
  return t(s.taglineKey);
}

export function scenarioDescription(s: DailyScenario): string {
  return t(s.descriptionKey);
}

const DIFFICULTY_KEYS: Record<DailyScenario['difficulty'], string> = {
  Kolay: 'daily.difficulty.easy',
  Orta: 'daily.difficulty.medium',
  Zor: 'daily.difficulty.hard',
  Efsane: 'daily.difficulty.legendary',
};

export function scenarioDifficulty(s: DailyScenario): string {
  return t(DIFFICULTY_KEYS[s.difficulty]);
}

export interface DailyRecord {
  date: string;
  scenarioId: DailyScenarioId;
  stars: number;
  remaining: number;
  score: number;
  passed: boolean;
}

interface DailyData {
  version: number;
  lastPlayed: string | null;
  streak: number;
  wins: number;
  bestStars: number;
  history: Record<string, DailyRecord>;
  rewards: Record<string, boolean>;
  /** Streak-freeze stock (max STREAK_FREEZE_MAX); bridges missed days. */
  freezes: number;
  /** Days protected by a consumed freeze. */
  frozenDays: string[];
  /** Last calendar day the game was opened (comeback detection). */
  lastSeen: string | null;
  lastComeback: string | null;
}

export const STREAK_FREEZE_MAX = 3;
export const STREAK_FREEZE_PRICE = 50;

function daysBetween(fromKey: string, toKey: string): number {
  const parse = (key: string): number => {
    const [y, m, d] = key.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((parse(toKey) - parse(fromKey)) / 86_400_000);
}

const STORAGE_KEY = 'solo-test-daily-v1';

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function localDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function previousDateKey(dateKey: string): string {
  const [y, m, d] = dateKey.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  date.setDate(date.getDate() - 1);
  return localDateKey(date);
}

export function hashString(value: string): number {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i++) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function dailySeed(dateKey: string, scenarioId: string): number {
  return hashString(`${dateKey}:${scenarioId}`);
}

export function getDailyScenario(dateKey = localDateKey()): DailyScenario {
  const index = hashString(dateKey) % DAILY_SCENARIOS.length;
  return DAILY_SCENARIOS[index];
}

function defaultData(): DailyData {
  return {
    version: 1,
    lastPlayed: null,
    streak: 0,
    wins: 0,
    bestStars: 0,
    history: {},
    rewards: {},
    freezes: 0,
    frozenDays: [],
    lastSeen: null,
    lastComeback: null,
  };
}

export class DailyStore {
  private data: DailyData;
  private storage: Storage | null;

  constructor(storage: Storage | null = safeStorage()) {
    this.storage = storage;
    this.data = this.load();
  }

  private load(): DailyData {
    if (!this.storage) return defaultData();
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw) as Partial<DailyData>;
      if (!parsed || typeof parsed !== 'object') return defaultData();
      const rawHistory =
        parsed.history && typeof parsed.history === 'object' ? parsed.history : {};
      const history: Record<string, DailyRecord> = {};
      for (const [key, value] of Object.entries(rawHistory)) {
        const record = (value && typeof value === 'object' ? value : {}) as Partial<DailyRecord>;
        history[key] = {
          date: typeof record.date === 'string' ? record.date : key,
          scenarioId: record.scenarioId ?? 'mastery',
          stars: Math.max(0, Math.min(3, Math.floor(Number(record.stars) || 0))),
          remaining: Math.max(0, Math.floor(Number(record.remaining) || 0)),
          score: Math.max(0, Math.floor(Number(record.score) || 0)),
          passed: Boolean(record.passed),
        };
      }
      const frozenDays = Array.isArray(parsed.frozenDays)
        ? parsed.frozenDays.filter((d): d is string => typeof d === 'string')
        : [];
      // Prune history/frozen days older than ~800 days so the sync blob
      // stays bounded over years of play (the streak walk caps at 3660).
      const cutoff = localDateKey(new Date(Date.now() - 800 * 86_400_000));
      for (const key of Object.keys(history)) {
        if (key < cutoff) delete history[key];
      }
      const prunedFrozen = frozenDays.filter(d => d >= cutoff);
      return {
        version: 1,
        lastPlayed: typeof parsed.lastPlayed === 'string' ? parsed.lastPlayed : null,
        streak: Math.max(0, Math.floor(Number(parsed.streak) || 0)),
        wins: Math.max(0, Math.floor(Number(parsed.wins) || 0)),
        bestStars: Math.max(0, Math.min(3, Math.floor(Number(parsed.bestStars) || 0))),
        history,
        rewards: parsed.rewards && typeof parsed.rewards === 'object' ? parsed.rewards : {},
        freezes: Math.max(0, Math.min(STREAK_FREEZE_MAX, Math.floor(Number(parsed.freezes) || 0))),
        frozenDays: prunedFrozen,
        lastSeen: typeof parsed.lastSeen === 'string' ? parsed.lastSeen : null,
        lastComeback: typeof parsed.lastComeback === 'string' ? parsed.lastComeback : null,
      };
    } catch {
      return defaultData();
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage failures and keep the in-memory state usable.
    }
  }

  get streak(): number {
    return this.data.streak;
  }

  get wins(): number {
    return this.data.wins;
  }

  get bestStars(): number {
    return this.data.bestStars;
  }

  get freezes(): number {
    return this.data.freezes;
  }

  isFrozen(dateKey: string): boolean {
    return this.data.frozenDays.includes(dateKey);
  }

  /** Buy one streak freeze (scene spends the coins first). Max stock applies. */
  addFreezePurchase(): boolean {
    if (this.data.freezes >= STREAK_FREEZE_MAX) return false;
    this.data.freezes++;
    this.save();
    return true;
  }

  /**
   * Record today's visit. Returns the gap since the previous visit and a
   * one-time comeback reward (2+ days away): 10 / 25 / 50 coins by length.
   */
  registerVisit(today: string = localDateKey()): { gapDays: number; comebackCoins: number } {
    const gapDays = this.data.lastSeen ? Math.max(0, daysBetween(this.data.lastSeen, today)) : 0;
    let comebackCoins = 0;
    if (gapDays >= 2 && this.data.lastComeback !== today) {
      comebackCoins = gapDays >= 7 ? 50 : gapDays >= 3 ? 25 : 10;
      this.data.lastComeback = today;
    }
    if (this.data.lastSeen !== today) {
      this.data.lastSeen = today;
      this.save();
    }
    return { gapDays, comebackCoins };
  }

  getRecord(dateKey: string): DailyRecord | null {
    return this.data.history[dateKey] ?? null;
  }

  getTodayRecord(): DailyRecord | null {
    return this.getRecord(localDateKey());
  }

  hasReward(dateKey: string): boolean {
    return Boolean(this.data.rewards[dateKey]);
  }

  recordResult(
    dateKey: string,
    scenarioId: DailyScenarioId,
    stars: number,
    remaining: number,
    passed: boolean,
    score = 0
  ): { previous: DailyRecord | null; isNewBest: boolean; streak: number; freezeEarned: boolean } {
    const previous = this.getRecord(dateKey);
    const safeScore = Math.max(0, Math.floor(Number(score) || 0));
    const isNewBest =
      !previous ||
      stars > previous.stars ||
      safeScore > (previous.score ?? 0) ||
      (passed && !previous.passed);
    const record: DailyRecord = {
      date: dateKey,
      scenarioId,
      stars: Math.max(previous?.stars ?? 0, Math.max(0, Math.min(3, Math.floor(stars)))),
      remaining: Math.max(0, Math.floor(remaining)),
      score: Math.max(previous?.score ?? 0, safeScore),
      passed,
    };

    if (isNewBest) this.data.history[dateKey] = record;

    let freezeEarned = false;
    if (passed) {
      if (!previous?.passed) {
        this.data.wins++;
        this.bridgeMissedDays(dateKey);
        this.data.streak = this.computeStreak(dateKey);
        if (this.data.streak > 0 && this.data.streak % 7 === 0 && this.data.freezes < STREAK_FREEZE_MAX) {
          this.data.freezes++;
          freezeEarned = true;
        }
        this.data.lastPlayed = dateKey;
      }
    } else {
      // A loss does not break the streak on its own: the day can still be
      // cleared later, and only a fully missed day should end a run.
      this.data.lastPlayed = dateKey;
    }

    this.data.bestStars = Math.max(this.data.bestStars, record.stars);
    this.save();
    return { previous, isNewBest, streak: this.data.streak, freezeEarned };
  }

  private hasPassedBefore(dateKey: string): boolean {
    let cursor = previousDateKey(dateKey);
    for (let steps = 0; steps <= 3660; steps++) {
      if (this.data.history[cursor]?.passed) return true;
      cursor = previousDateKey(cursor);
    }
    return false;
  }

  /**
   * Spend freezes to bridge missed days immediately before a fresh win, so
   * an occasional absence does not erase a long streak. Only gaps that lead
   * back to an earlier clear are bridged.
   */
  private bridgeMissedDays(dateKey: string): void {
    let cursor = previousDateKey(dateKey);
    for (let steps = 0; steps <= 3660 && this.data.freezes > 0; steps++) {
      if (this.data.history[cursor]?.passed) return;
      if (this.isFrozen(cursor)) {
        cursor = previousDateKey(cursor);
        continue;
      }
      if (!this.hasPassedBefore(cursor)) return;
      this.data.freezes--;
      this.data.frozenDays.push(cursor);
      cursor = previousDateKey(cursor);
    }
  }

  /** Counts consecutive cleared days ending at `dateKey`; frozen days continue the chain. */
  private computeStreak(dateKey: string): number {
    let streak = 0;
    let cursor = dateKey;
    // Cap the walk so malformed history cannot spin forever.
    while (streak <= 3660 && (this.data.history[cursor]?.passed || this.isFrozen(cursor))) {
      streak++;
      cursor = previousDateKey(cursor);
    }
    return streak;
  }

  markReward(dateKey: string): void {
    this.data.rewards[dateKey] = true;
    this.save();
  }

  snapshot(): DailyData {
    return JSON.parse(JSON.stringify(this.data)) as DailyData;
  }
}
