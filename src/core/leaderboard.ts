/**
 * Local leaderboard ("Enler").
 *
 * The storage class is deliberately small and UI-agnostic so it can be swapped
 * for a database-backed repository later without touching the game scene.
 * Entries are keyed by chapter (best run only) or by daily date (one best run
 * per day) to keep the table meaningful.
 */

export type ScoreMode = 'chapter' | 'daily';

export interface ScoreEntry {
  key: string;
  id: string;
  name: string;
  mode: ScoreMode;
  chapter: number | null;
  seasonKey: string | null;
  label: string;
  score: number;
  stars: number;
  remaining: number;
  moves: number;
  date: string;
  createdAt: number;
}

export interface NewScoreInput {
  name: string;
  mode: ScoreMode;
  chapter?: number | null;
  seasonKey?: string | null;
  label: string;
  score?: number;
  stars: number;
  remaining: number;
  moves: number;
  date: string;
}

interface LeaderboardData {
  version: number;
  entries: ScoreEntry[];
}

const STORAGE_KEY = 'solo-test-leaderboard-v1';
const MAX_ENTRIES = 120;

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function defaultData(): LeaderboardData {
  return { version: 1, entries: [] };
}

function scoreKey(input: NewScoreInput): string {
  return input.mode === 'chapter'
    ? `chapter:${input.chapter ?? 0}`
    : `daily:${input.date}`;
}

/** Estimate for entries saved before scores existed, so old rows stay comparable. */
function fallbackScore(stars: number, remaining: number, moves: number): number {
  return Math.max(0, stars * 1500 - remaining * 100 - moves * 5);
}

function isBetter(next: ScoreEntry, current: ScoreEntry): boolean {
  if (next.score !== current.score) return next.score > current.score;
  if (next.stars !== current.stars) return next.stars > current.stars;
  if (next.remaining !== current.remaining) return next.remaining < current.remaining;
  return next.moves < current.moves;
}

function sortEntries(entries: ScoreEntry[]): ScoreEntry[] {
  return [...entries].sort((a, b) => {
    if (a.score !== b.score) return b.score - a.score;
    if (a.stars !== b.stars) return b.stars - a.stars;
    if (a.remaining !== b.remaining) return a.remaining - b.remaining;
    if (a.moves !== b.moves) return a.moves - b.moves;
    return a.createdAt - b.createdAt;
  });
}

function makeId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export class LeaderboardStore {
  private data: LeaderboardData;
  private storage: Storage | null;

  constructor(storage: Storage | null = safeStorage()) {
    this.storage = storage;
    this.data = this.load();
  }

  private load(): LeaderboardData {
    if (!this.storage) return defaultData();
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw) as Partial<LeaderboardData>;
      if (!parsed || !Array.isArray(parsed.entries)) return defaultData();
      const entries = parsed.entries
        .filter((entry): entry is ScoreEntry => Boolean(entry) && typeof entry === 'object')
        .map(entry => {
          const stars = Math.max(0, Math.min(3, Math.floor(Number(entry.stars) || 0)));
          const remaining = Math.max(0, Math.floor(Number(entry.remaining) || 0));
          const moves = Math.max(0, Math.floor(Number(entry.moves) || 0));
          const rawScore = Number(entry.score);
          return {
            key: String(entry.key ?? ''),
            id: String(entry.id ?? makeId()),
            name: String(entry.name ?? 'Oyuncu').slice(0, 16),
            mode: (entry.mode === 'daily' ? 'daily' : 'chapter') as ScoreMode,
            chapter: Number.isFinite(entry.chapter) ? Number(entry.chapter) : null,
            seasonKey: typeof entry.seasonKey === 'string' ? entry.seasonKey : null,
            label: String(entry.label ?? ''),
            score: Number.isFinite(rawScore)
              ? Math.max(0, Math.floor(rawScore))
              : fallbackScore(stars, remaining, moves),
            stars,
            remaining,
            moves,
            date: typeof entry.date === 'string' ? entry.date : '',
            createdAt: Number.isFinite(entry.createdAt) ? Number(entry.createdAt) : Date.now(),
          };
        });
      return { version: 1, entries: sortEntries(entries).slice(0, MAX_ENTRIES) };
    } catch {
      return defaultData();
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Keep the in-memory table usable when storage is unavailable.
    }
  }

  /** Insert a run, keeping only the best score per chapter or per daily date. */
  add(input: NewScoreInput): { entry: ScoreEntry; isBest: boolean } {
    const key = scoreKey(input);
    const entry: ScoreEntry = {
      key,
      id: makeId(),
      name: input.name.slice(0, 16) || 'Oyuncu',
      mode: input.mode,
      chapter: input.chapter ?? null,
      seasonKey: input.seasonKey ?? null,
      label: input.label,
      score: Math.max(0, Math.floor(Number(input.score) || 0)),
      stars: Math.max(0, Math.min(3, Math.floor(input.stars))),
      remaining: Math.max(0, Math.floor(input.remaining)),
      moves: Math.max(0, Math.floor(input.moves)),
      date: input.date,
      createdAt: Date.now(),
    };

    const existing = this.data.entries.find(item => item.key === key);
    if (existing && !isBetter(entry, existing)) {
      return { entry: existing, isBest: false };
    }

    if (existing) {
      this.data.entries = this.data.entries.filter(item => item.key !== key);
    }
    this.data.entries.push(entry);
    this.data.entries = sortEntries(this.data.entries).slice(0, MAX_ENTRIES);
    this.save();
    return { entry, isBest: true };
  }

  top(limit = 20, mode?: ScoreMode): ScoreEntry[] {
    const filtered = mode
      ? this.data.entries.filter(entry => entry.mode === mode)
      : this.data.entries;
    return sortEntries(filtered).slice(0, Math.max(0, limit));
  }

  get size(): number {
    return this.data.entries.length;
  }

  clear(): void {
    this.data = defaultData();
    this.save();
  }

  snapshot(): LeaderboardData {
    return JSON.parse(JSON.stringify(this.data)) as LeaderboardData;
  }
}
