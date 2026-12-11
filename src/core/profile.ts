/**
 * Player profile (local only).
 *
 * A backend/account layer is intentionally deferred. For now the display name
 * used by the local leaderboard is stored on the device so the entry menu and
 * score table have something stable to show.
 */

export interface ProfileData {
  version: number;
  name: string;
  created: number;
}

const STORAGE_KEY = 'solo-test-profile-v1';
export const MAX_PLAYER_NAME = 16;

export function sanitizePlayerName(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, MAX_PLAYER_NAME);
}

function defaultData(): ProfileData {
  return { version: 1, name: '', created: Date.now() };
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class ProfileStore {
  private data: ProfileData;
  private storage: Storage | null;

  constructor(storage: Storage | null = safeStorage()) {
    this.storage = storage;
    this.data = this.load();
  }

  private load(): ProfileData {
    if (!this.storage) return defaultData();
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw) as Partial<ProfileData>;
      if (!parsed || typeof parsed !== 'object') return defaultData();
      return {
        version: 1,
        name: sanitizePlayerName(parsed.name),
        created: Number.isFinite(parsed.created) ? Number(parsed.created) : Date.now(),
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
      // Private mode / quota: keep the in-memory profile usable.
    }
  }

  get name(): string {
    return this.data.name;
  }

  set name(value: string) {
    const next = sanitizePlayerName(value);
    if (next === this.data.name) return;
    this.data.name = next;
    this.save();
  }

  hasName(): boolean {
    return this.data.name.length >= 2;
  }

  get displayName(): string {
    return this.hasName() ? this.data.name : 'Oyuncu';
  }

  snapshot(): ProfileData {
    return { ...this.data };
  }

  reset(): void {
    this.data = defaultData();
    this.save();
  }
}
