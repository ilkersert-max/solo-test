/**
 * Daily (and future weekly) missions.
 *
 * Progress is fed by explicit gameplay events from the scene (captures,
 * wins, joker use, chaos survived...), never by replay-farming a finished
 * level: the same successful run only counts once per finish, and captures
 * are counted as they happen in real play. Mission selection is
 * deterministic per period key, so the same day shows the same three
 * missions for every player without a backend.
 *
 * Weekly missions run on the same engine (feed, claim, chest) and the
 * free season track below pays scaled rewards for lifetime stars.
 */

import { hashString, localDateKey } from './daily';
import { makeRng, shuffleInPlace } from './rng';
import type { JokerType } from './joker-system';

export type MissionPeriod = 'daily' | 'weekly';
export type MissionMetric =
  | 'captures'
  | 'wins'
  | 'noJokerWins'
  | 'jokersUsed'
  | 'chaosSurvived'
  | 'perfectClears'
  | 'dailyWins'
  | 'coinsEarned'
  | 'comboBest';

export interface MissionDef {
  id: string;
  period: MissionPeriod;
  icon: string;
  titleKey: string;
  descriptionKey: string;
  metric: MissionMetric;
  target: number;
  rewardCoins: number;
}

export const DAILY_CHEST_REWARD = 25;
export const WEEKLY_CHEST_REWARD = 150;

/** Free season track: 20 tiers gated by lifetime stars (tier n needs n×10). */
export const SEASON_TIER_COUNT = 20;

export interface SeasonReward {
  coins: number;
  joker?: JokerType;
}

export function seasonTierRequirement(tier: number): number {
  return tier * 10;
}

export function seasonTierReward(tier: number): SeasonReward {
  const reward: SeasonReward = { coins: 15 + tier * 5 };
  const jokers: JokerType[] = ['rocket', 'shield', 'magnet', 'bomb'];
  if (tier % 5 === 0) reward.joker = jokers[(tier / 5 - 1) % jokers.length];
  return reward;
}

const DAILY_POOL: MissionDef[] = [
  { id: 'captures-12', period: 'daily', icon: '🎯', titleKey: 'mission.captures-12.title', descriptionKey: 'mission.captures-12.description', metric: 'captures', target: 12, rewardCoins: 15 },
  { id: 'combo-4', period: 'daily', icon: '🔥', titleKey: 'mission.combo-4.title', descriptionKey: 'mission.combo-4.description', metric: 'comboBest', target: 4, rewardCoins: 20 },
  { id: 'win-1', period: 'daily', icon: '🏆', titleKey: 'mission.win-1.title', descriptionKey: 'mission.win-1.description', metric: 'wins', target: 1, rewardCoins: 15 },
  { id: 'nojoker-1', period: 'daily', icon: '🧠', titleKey: 'mission.nojoker-1.title', descriptionKey: 'mission.nojoker-1.description', metric: 'noJokerWins', target: 1, rewardCoins: 25 },
  { id: 'jokers-2', period: 'daily', icon: '🃏', titleKey: 'mission.jokers-2.title', descriptionKey: 'mission.jokers-2.description', metric: 'jokersUsed', target: 2, rewardCoins: 15 },
  { id: 'chaos-5', period: 'daily', icon: '🌪️', titleKey: 'mission.chaos-5.title', descriptionKey: 'mission.chaos-5.description', metric: 'chaosSurvived', target: 5, rewardCoins: 20 },
  { id: 'perfect-1', period: 'daily', icon: '💎', titleKey: 'mission.perfect-1.title', descriptionKey: 'mission.perfect-1.description', metric: 'perfectClears', target: 1, rewardCoins: 30 },
  { id: 'daily-1', period: 'daily', icon: '📅', titleKey: 'mission.daily-1.title', descriptionKey: 'mission.daily-1.description', metric: 'dailyWins', target: 1, rewardCoins: 25 },
  { id: 'coins-30', period: 'daily', icon: '🪙', titleKey: 'mission.coins-30.title', descriptionKey: 'mission.coins-30.description', metric: 'coinsEarned', target: 30, rewardCoins: 15 },
];

const WEEKLY_POOL: MissionDef[] = [
  { id: 'w-captures-60', period: 'weekly', icon: '🎯', titleKey: 'mission.w-captures-60.title', descriptionKey: 'mission.w-captures-60.description', metric: 'captures', target: 60, rewardCoins: 60 },
  { id: 'w-wins-8', period: 'weekly', icon: '🏆', titleKey: 'mission.w-wins-8.title', descriptionKey: 'mission.w-wins-8.description', metric: 'wins', target: 8, rewardCoins: 80 },
  { id: 'w-chaos-25', period: 'weekly', icon: '🌪️', titleKey: 'mission.w-chaos-25.title', descriptionKey: 'mission.w-chaos-25.description', metric: 'chaosSurvived', target: 25, rewardCoins: 80 },
  { id: 'w-perfect-2', period: 'weekly', icon: '💎', titleKey: 'mission.w-perfect-2.title', descriptionKey: 'mission.w-perfect-2.description', metric: 'perfectClears', target: 2, rewardCoins: 120 },
  { id: 'w-daily-3', period: 'weekly', icon: '📅', titleKey: 'mission.w-daily-3.title', descriptionKey: 'mission.w-daily-3.description', metric: 'dailyWins', target: 3, rewardCoins: 100 },
  { id: 'w-combo-8', period: 'weekly', icon: '🔥', titleKey: 'mission.w-combo-8.title', descriptionKey: 'mission.w-combo-8.description', metric: 'comboBest', target: 8, rewardCoins: 100 },
];

export interface MissionOptions {
  /** Chaos missions only make sense once jokes have been unlocked (chapter 13+). */
  chaosUnlocked?: boolean;
}

function pickMissions(pool: MissionDef[], periodKey: string, options: MissionOptions): MissionDef[] {
  const available = pool.filter(def => def.metric !== 'chaosSurvived' || options.chaosUnlocked !== false);
  const rng = makeRng(hashString(periodKey));
  return shuffleInPlace([...available], rng).slice(0, 3);
}

export function getDailyMissions(dateKey: string = localDateKey(), options: MissionOptions = {}): MissionDef[] {
  return pickMissions(DAILY_POOL, `daily:${dateKey}`, options);
}

/** ISO-style week key (Monday start), e.g. `2026-W50`. */
export function weekKey(date = new Date()): string {
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = (target.getDay() + 6) % 7; // Monday = 0
  target.setDate(target.getDate() - day + 3); // Thursday of this week
  const firstThursday = new Date(target.getFullYear(), 0, 4);
  const fyDay = (firstThursday.getDay() + 6) % 7;
  firstThursday.setDate(firstThursday.getDate() - fyDay + 3);
  const week = 1 + Math.round((target.getTime() - firstThursday.getTime()) / (7 * 24 * 60 * 60 * 1000));
  return `${target.getFullYear()}-W${String(week).padStart(2, '0')}`;
}

export function getWeeklyMissions(key: string = weekKey(), options: MissionOptions = {}): MissionDef[] {
  return pickMissions(WEEKLY_POOL, `weekly:${key}`, options);
}

interface PeriodData {
  period: string;
  values: Partial<Record<MissionMetric, number>>;
  claimed: Record<string, boolean>;
  chestClaimed: boolean;
}

interface MissionsData {
  version: number;
  daily: PeriodData;
  weekly: PeriodData;
  /** Claimed free season-track tiers (1..SEASON_TIER_COUNT). */
  seasonClaimed: number[];
}

const STORAGE_KEY = 'solo-test-missions-v1';

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function emptyPeriod(period: string): PeriodData {
  return { period, values: {}, claimed: {}, chestClaimed: false };
}

function safeCount(value: unknown): number {
  const n = Math.floor(Number(value) || 0);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function sanitizePeriod(raw: unknown): PeriodData {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<PeriodData>;
  const values: Partial<Record<MissionMetric, number>> = {};
  if (parsed.values && typeof parsed.values === 'object') {
    for (const [metric, value] of Object.entries(parsed.values)) {
      values[metric as MissionMetric] = safeCount(value);
    }
  }
  const claimed: Record<string, boolean> = {};
  if (parsed.claimed && typeof parsed.claimed === 'object') {
    for (const [id, flag] of Object.entries(parsed.claimed)) {
      if (flag) claimed[id] = true;
    }
  }
  return {
    period: typeof parsed.period === 'string' ? parsed.period : '',
    values,
    claimed,
    chestClaimed: Boolean(parsed.chestClaimed),
  };
}

export class MissionsStore {
  private data: MissionsData;
  private storage: Storage | null;

  constructor(storage: Storage | null = safeStorage()) {
    this.storage = storage;
    this.data = this.load();
    this.rollPeriods();
  }

  private load(): MissionsData {
    const fallback: MissionsData = {
      version: 1,
      daily: emptyPeriod(localDateKey()),
      weekly: emptyPeriod(weekKey()),
      seasonClaimed: [],
    };
    if (!this.storage) return fallback;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<MissionsData>;
      const seasonClaimed = Array.isArray(parsed.seasonClaimed)
        ? [...new Set(parsed.seasonClaimed.map(t => Math.floor(Number(t) || 0)).filter(t => t >= 1 && t <= SEASON_TIER_COUNT))].sort((a, b) => a - b)
        : [];
      return {
        version: 1,
        daily: sanitizePeriod(parsed.daily),
        weekly: sanitizePeriod(parsed.weekly),
        seasonClaimed,
      };
    } catch {
      return fallback;
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Keep in-memory progress usable when storage is unavailable.
    }
  }

  /** Reset a bucket silently when its calendar period has moved on. */
  private rollPeriods(today: Date = new Date()): void {
    const day = localDateKey(today);
    const week = weekKey(today);
    let changed = false;
    if (this.data.daily.period !== day) {
      this.data.daily = emptyPeriod(day);
      changed = true;
    }
    if (this.data.weekly.period !== week) {
      this.data.weekly = emptyPeriod(week);
      changed = true;
    }
    if (changed) this.save();
  }

  private bucket(period: MissionPeriod): PeriodData {
    this.rollPeriods();
    return period === 'daily' ? this.data.daily : this.data.weekly;
  }

  /** Add to a cumulative metric (captures, wins, coins...). Feeds both periods by default. */
  add(metric: MissionMetric, amount = 1, periods: MissionPeriod[] = ['daily', 'weekly']): void {
    const value = Math.max(0, Math.floor(amount));
    if (value === 0) return;
    for (const period of periods) {
      const bucket = this.bucket(period);
      bucket.values[metric] = (bucket.values[metric] ?? 0) + value;
    }
    this.save();
  }

  /** Raise a "best in period" metric (comboBest) without farming repeats. */
  recordMax(metric: MissionMetric, value: number, periods: MissionPeriod[] = ['daily', 'weekly']): void {
    const safe = Math.max(0, Math.floor(value));
    if (safe === 0) return;
    for (const period of periods) {
      const bucket = this.bucket(period);
      bucket.values[metric] = Math.max(bucket.values[metric] ?? 0, safe);
    }
    this.save();
  }

  progress(period: MissionPeriod, def: MissionDef): number {
    return Math.min(def.target, this.bucket(period).values[def.metric] ?? 0);
  }

  rawProgress(period: MissionPeriod, metric: MissionMetric): number {
    return this.bucket(period).values[metric] ?? 0;
  }

  isClaimed(period: MissionPeriod, def: MissionDef): boolean {
    return Boolean(this.bucket(period).claimed[def.id]);
  }

  isComplete(period: MissionPeriod, def: MissionDef): boolean {
    return this.rawProgress(period, def.metric) >= def.target;
  }

  /** Missions whose reward can be claimed right now (menu badge). */
  claimableCount(period: MissionPeriod = 'daily', options: MissionOptions = {}): number {
    const defs = period === 'daily' ? getDailyMissions(localDateKey(), options) : getWeeklyMissions(weekKey(), options);
    return defs.filter(def => this.isComplete(period, def) && !this.isClaimed(period, def)).length;
  }

  /** Missions that just became completable — used for the finish toast. */
  newlyCompletable(period: MissionPeriod, progressBefore: Map<string, number>, options: MissionOptions = {}): MissionDef[] {
    const defs = period === 'daily' ? getDailyMissions(localDateKey(), options) : getWeeklyMissions(weekKey(), options);
    return defs.filter(def => {
      const before = progressBefore.get(def.id) ?? 0;
      return before < def.target && this.isComplete(period, def) && !this.isClaimed(period, def);
    });
  }

  /** Snapshot of current progress keyed by mission id (toast diffing). */
  progressSnapshot(period: MissionPeriod, options: MissionOptions = {}): Map<string, number> {
    const snapshot = new Map<string, number>();
    const defs = period === 'daily' ? getDailyMissions(localDateKey(), options) : getWeeklyMissions(weekKey(), options);
    for (const def of defs) {
      snapshot.set(def.id, this.rawProgress(period, def.metric));
    }
    return snapshot;
  }

  dailyProgressSnapshot(options: MissionOptions = {}): Map<string, number> {
    return this.progressSnapshot('daily', options);
  }

  claim(period: MissionPeriod, def: MissionDef): number {
    const bucket = this.bucket(period);
    if (bucket.claimed[def.id] || !this.isComplete(period, def)) return 0;
    bucket.claimed[def.id] = true;
    this.save();
    return def.rewardCoins;
  }

  claimedCount(period: MissionPeriod, options: MissionOptions = {}): number {
    const defs = period === 'daily' ? getDailyMissions(localDateKey(), options) : getWeeklyMissions(weekKey(), options);
    return defs.filter(def => this.isClaimed(period, def)).length;
  }

  claimedDailyCount(options: MissionOptions = {}): number {
    return this.claimedCount('daily', options);
  }

  canClaimChest(period: MissionPeriod, options: MissionOptions = {}): boolean {
    const bucket = this.bucket(period);
    if (bucket.chestClaimed) return false;
    const defs = period === 'daily' ? getDailyMissions(localDateKey(), options) : getWeeklyMissions(weekKey(), options);
    return defs.length > 0 && defs.every(def => bucket.claimed[def.id]);
  }

  claimChest(period: MissionPeriod, options: MissionOptions = {}): number {
    if (!this.canClaimChest(period, options)) return 0;
    this.bucket(period).chestClaimed = true;
    this.save();
    return period === 'daily' ? DAILY_CHEST_REWARD : WEEKLY_CHEST_REWARD;
  }

  isChestClaimed(period: MissionPeriod): boolean {
    return this.bucket(period).chestClaimed;
  }

  /* ---------------- Free season track (lifetime stars) ---------------- */

  claimedSeasonTiers(): number[] {
    return [...this.data.seasonClaimed];
  }

  isSeasonTierClaimed(tier: number): boolean {
    return this.data.seasonClaimed.includes(tier);
  }

  /** Highest tier whose star requirement is met (0 when none). */
  seasonTierReached(totalStars: number): number {
    let reached = 0;
    for (let tier = 1; tier <= SEASON_TIER_COUNT; tier++) {
      if (totalStars >= seasonTierRequirement(tier)) reached = tier;
    }
    return reached;
  }

  /** First unclaimed tier already unlocked by stars, if any (menu badge). */
  nextClaimableSeasonTier(totalStars: number): number | null {
    const reached = this.seasonTierReached(totalStars);
    for (let tier = 1; tier <= reached; tier++) {
      if (!this.data.seasonClaimed.includes(tier)) return tier;
    }
    return null;
  }

  claimSeasonTier(tier: number, totalStars: number): SeasonReward | null {
    if (tier < 1 || tier > SEASON_TIER_COUNT) return null;
    if (this.data.seasonClaimed.includes(tier)) return null;
    if (totalStars < seasonTierRequirement(tier)) return null;
    this.data.seasonClaimed.push(tier);
    this.data.seasonClaimed.sort((a, b) => a - b);
    this.save();
    return seasonTierReward(tier);
  }

  snapshot(): MissionsData {
    return JSON.parse(JSON.stringify(this.data)) as MissionsData;
  }
}
