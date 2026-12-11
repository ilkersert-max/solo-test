/**
 * Local coin economy and joker inventory.
 * No real-money purchases and no database here; everything is offline for now.
 */

import type { JokerType } from './joker-system';
import { t } from '../i18n';

export const STARTING_COINS = 20;
export const DAILY_REWARD = 10;

export const JOKER_PRICES: Record<JokerType, number> = {
  rocket: 12,
  bomb: 18,
  magnet: 12,
  shield: 10,
  reverse: 14,
  'extra-move': 16,
  sweep: 14,
  combo: 20,
  portal: 12,
};

export interface EconomyData {
  version: number;
  coins: number;
  inventory: Partial<Record<JokerType, number>>;
  lastDailyReward: string | null;
}

export interface DailyRewardResult {
  ok: boolean;
  amount: number;
  message: string;
}

const STORAGE_KEY = 'solo-test-economy-v1';

function defaultData(): EconomyData {
  return {
    version: 1,
    coins: STARTING_COINS,
    inventory: {},
    lastDailyReward: null,
  };
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function localDateKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class EconomyStore {
  private data: EconomyData;
  private storage: Storage | null;

  constructor(storage: Storage | null = safeStorage()) {
    this.storage = storage;
    this.data = this.load();
  }

  private load(): EconomyData {
    if (!this.storage) return defaultData();
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return defaultData();
      const parsed = JSON.parse(raw) as Partial<EconomyData>;
      if (!parsed || typeof parsed !== 'object') return defaultData();
      return {
        version: 1,
        coins: Math.max(0, Math.floor(Number(parsed.coins) || 0)),
        inventory: parsed.inventory && typeof parsed.inventory === 'object' ? parsed.inventory : {},
        lastDailyReward: typeof parsed.lastDailyReward === 'string' ? parsed.lastDailyReward : null,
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
      // Ignore storage failures; keep in-memory state consistent.
    }
  }

  get coins(): number {
    return this.data.coins;
  }

  addCoins(amount: number): void {
    if (!Number.isFinite(amount) || amount <= 0) return;
    this.data.coins += Math.floor(amount);
    this.save();
  }

  spendCoins(amount: number): boolean {
    const cost = Math.floor(amount);
    if (!Number.isFinite(cost) || cost <= 0 || this.data.coins < cost) return false;
    this.data.coins -= cost;
    this.save();
    return true;
  }

  getInventory(type: JokerType): number {
    return Math.max(0, Math.floor(this.data.inventory[type] || 0));
  }

  addJoker(type: JokerType, amount = 1): void {
    const count = Math.max(0, Math.floor(amount));
    if (count <= 0) return;
    this.data.inventory[type] = this.getInventory(type) + count;
    this.save();
  }

  consumeJoker(type: JokerType): boolean {
    const current = this.getInventory(type);
    if (current <= 0) return false;
    this.data.inventory[type] = current - 1;
    this.save();
    return true;
  }

  canClaimDailyReward(): boolean {
    return this.data.lastDailyReward !== localDateKey();
  }

  claimDailyReward(): DailyRewardResult {
    const today = localDateKey();
    if (this.data.lastDailyReward === today) {
      return { ok: false, amount: 0, message: t('economy.dailyRewardDone') };
    }
    this.data.lastDailyReward = today;
    this.data.coins += DAILY_REWARD;
    this.save();
    return { ok: true, amount: DAILY_REWARD, message: t('economy.dailyRewardGot', { amount: DAILY_REWARD }) };
  }

  snapshot(): EconomyData {
    return JSON.parse(JSON.stringify(this.data)) as EconomyData;
  }
}
