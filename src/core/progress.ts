/**
 * Local progress store.
 * Database is intentionally deferred; progress lives in localStorage for now.
 */

import { t } from '../i18n';

export interface LevelRecord {
  stars: number;
  bestPegs: number;
  bestScore: number;
  cleared: boolean;
  rewarded: boolean;
}

export interface ProgressData {
  version: number;
  currentChapter: number;
  unlockedChapter: number;
  xp: number;
  levels: Record<number, LevelRecord>;
}

/** XP needed to reach `level` (level 1 starts at 0 XP). */
export function xpRequiredForLevel(level: number): number {
  const safe = Math.max(1, Math.floor(level));
  return 120 * (safe - 1) * (safe - 1);
}

export function levelForXp(xp: number): number {
  return Math.floor(Math.sqrt(Math.max(0, Math.floor(xp)) / 120)) + 1;
}

export function playerTitleForLevel(level: number): string {
  if (level >= 20) return t('title.legend');
  if (level >= 15) return t('title.master');
  if (level >= 10) return t('title.strategist');
  if (level >= 5) return t('title.apprentice');
  if (level >= 3) return t('title.amateur');
  return t('title.novice');
}

const STORAGE_KEY = 'solo-test-progress-v1';

function defaultData(): ProgressData {
  return {
    version: 1,
    currentChapter: 1,
    unlockedChapter: 1,
    xp: 0,
    levels: {},
  };
}

function normalizeLevelRecord(raw: unknown): LevelRecord {
  const record = (raw && typeof raw === 'object' ? raw : {}) as Partial<LevelRecord>;
  return {
    stars: Math.max(0, Math.min(3, Math.floor(Number(record.stars) || 0))),
    bestPegs: Math.max(0, Math.floor(Number(record.bestPegs) || 0)),
    bestScore: Math.max(0, Math.floor(Number(record.bestScore) || 0)),
    cleared: Boolean(record.cleared),
    rewarded: Boolean(record.rewarded),
  };
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class ProgressStore {
  private data: ProgressData;
  private storage: Storage | null;

  constructor(storage: Storage | null = safeStorage()) {
    this.storage = storage;
    this.data = this.load();
  }

  private load(): ProgressData {
    if (!this.storage) return defaultData();
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw) as Partial<ProgressData>;
      if (!parsed || typeof parsed !== 'object') return defaultData();
      const rawLevels =
        parsed.levels && typeof parsed.levels === 'object' ? parsed.levels : {};
      const levels: Record<number, LevelRecord> = {};
      for (const [key, value] of Object.entries(rawLevels)) {
        const chapter = Number(key);
        if (Number.isFinite(chapter)) levels[chapter] = normalizeLevelRecord(value);
      }
      return {
        version: 1,
        currentChapter: this.clampChapter(parsed.currentChapter),
        unlockedChapter: this.clampChapter(parsed.unlockedChapter),
        xp: Math.max(0, Math.floor(Number(parsed.xp) || 0)),
        levels,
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
      // Storage may be unavailable (private mode / quota). Game stays playable.
    }
  }

  private clampChapter(value: unknown): number {
    const n = typeof value === 'number' && Number.isFinite(value) ? Math.floor(value) : 1;
    // Keep in sync with TOTAL_CHAPTERS in content/levels.ts (7 seasons x 12).
    return Math.max(1, Math.min(84, n));
  }

  get currentChapter(): number {
    return this.data.currentChapter;
  }

  get unlockedChapter(): number {
    return this.data.unlockedChapter;
  }

  setCurrentChapter(chapter: number): void {
    const value = this.clampChapter(chapter);
    if (this.data.currentChapter !== value) {
      this.data.currentChapter = value;
      this.save();
    }
  }

  unlock(chapter: number): void {
    const value = this.clampChapter(chapter);
    if (value > this.data.unlockedChapter) {
      this.data.unlockedChapter = value;
      this.save();
    }
  }

  isUnlocked(chapter: number): boolean {
    return this.clampChapter(chapter) <= this.data.unlockedChapter;
  }

  getRecord(chapter: number): LevelRecord | undefined {
    return this.data.levels[this.clampChapter(chapter)];
  }

  /** Returns true when this result improves the stored record (stars or score). */
  recordResult(chapter: number, stars: number, remainingPegs: number, score = 0): boolean {
    const key = this.clampChapter(chapter);
    const previous = this.data.levels[key];
    const safeStars = Math.max(0, Math.min(3, Math.floor(stars)));
    const safePegs = Math.max(0, Math.floor(remainingPegs));
    const safeScore = Math.max(0, Math.floor(Number(score) || 0));
    const improved =
      !previous || safeStars > previous.stars || safeScore > (previous.bestScore ?? 0);

    this.data.levels[key] = {
      stars: Math.max(previous?.stars ?? 0, safeStars),
      bestPegs: previous ? Math.min(previous.bestPegs, safePegs) : safePegs,
      bestScore: Math.max(previous?.bestScore ?? 0, safeScore),
      cleared: (previous?.cleared ?? false) || safeStars > 0,
      rewarded: previous?.rewarded ?? false,
    };
    this.save();
    return improved;
  }

  markRewarded(chapter: number): void {
    const key = this.clampChapter(chapter);
    const record = this.data.levels[key];
    if (!record) return;
    if (!record.rewarded) {
      record.rewarded = true;
      this.save();
    }
  }

  isRewarded(chapter: number): boolean {
    return this.getRecord(chapter)?.rewarded === true;
  }

  totalStars(): number {
    return Object.values(this.data.levels).reduce((sum, r) => sum + (r.stars || 0), 0);
  }

  totalBestScore(): number {
    return Object.values(this.data.levels).reduce(
      (sum, r) => sum + Math.max(0, Math.floor(r.bestScore || 0)),
      0
    );
  }

  get xp(): number {
    return this.data.xp;
  }

  get playerLevel(): number {
    return levelForXp(this.data.xp);
  }

  addXp(amount: number): { xp: number; level: number; previousLevel: number; leveledUp: boolean } {
    const previousLevel = this.playerLevel;
    const gain = Math.max(0, Math.floor(amount));
    if (gain > 0) {
      this.data.xp += gain;
      this.save();
    }
    const level = this.playerLevel;
    return { xp: this.data.xp, level, previousLevel, leveledUp: level > previousLevel };
  }

  reset(): void {
    this.data = defaultData();
    this.save();
  }

  snapshot(): ProgressData {
    return JSON.parse(JSON.stringify(this.data)) as ProgressData;
  }
}
