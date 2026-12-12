/**
 * Local analytics event queue (funnel instrumentation).
 *
 * Every gameplay funnel step is recorded to a small ring buffer on the
 * device. The queue itself never leaves the device (it is excluded from
 * cloud sync — see SYNC_EXCLUDED_KEYS in game/cloud.ts); when a real
 * analytics provider is chosen, this queue becomes the upload source and
 * only the transport changes. The buffer is capped so it can never grow
 * without bound.
 */

export type AnalyticsValue = string | number | boolean | null;

export interface AnalyticsEvent {
  name: string;
  at: number;
  props: Record<string, AnalyticsValue>;
}

const STORAGE_KEY = 'solo-test-analytics-v1';
const MAX_EVENTS = 200;

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export class AnalyticsQueue {
  private events: AnalyticsEvent[] = [];
  private storage: Storage | null;

  constructor(storage: Storage | null = safeStorage()) {
    this.storage = storage;
    this.events = this.load();
  }

  private load(): AnalyticsEvent[] {
    if (!this.storage) return [];
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw) as unknown;
      if (!Array.isArray(parsed)) return [];
      return parsed
        .filter(
          (entry): entry is AnalyticsEvent =>
            Boolean(entry) &&
            typeof entry === 'object' &&
            typeof (entry as AnalyticsEvent).name === 'string'
        )
        .slice(-MAX_EVENTS);
    } catch {
      return [];
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.events));
    } catch {
      // Storage quota/full disk must never break gameplay.
    }
  }

  track(name: string, props: Record<string, AnalyticsValue> = {}): void {
    this.events.push({ name, at: Date.now(), props });
    if (this.events.length > MAX_EVENTS) {
      this.events = this.events.slice(-MAX_EVENTS);
    }
    this.save();
  }

  get size(): number {
    return this.events.length;
  }

  counts(): Record<string, number> {
    const result: Record<string, number> = {};
    for (const event of this.events) {
      result[event.name] = (result[event.name] ?? 0) + 1;
    }
    return result;
  }

  snapshot(): AnalyticsEvent[] {
    return this.events.map(event => ({ ...event, props: { ...event.props } }));
  }

  clear(): void {
    this.events = [];
    this.save();
  }
}
