import { expect, type Page } from '@playwright/test';

/* eslint-disable @typescript-eslint/no-explicit-any */

export interface SeedOptions {
  chapter?: number;
  unlocked?: number;
  coins?: number;
  /** Seed this many 3-star cleared levels (season track tests). */
  starredLevels?: number;
  onboardingSeen?: boolean;
  /** Seed a daily streak of N passed days ending yesterday. */
  dailyStreakDays?: number;
  /** UI locale to pin (existing suites expect Turkish). */
  locale?: 'tr' | 'en';
  /** Starting joker inventory by type (e.g. { bomb: 1 }). */
  inventory?: Record<string, number>;
  /** Joker types whose one-time guide was already shown. */
  seenJokers?: string[];
}

/** Write a deterministic save into localStorage (run before loadGame). */
export async function seedSave(page: Page, opts: SeedOptions = {}): Promise<void> {
  // localStorage is origin-bound: visit the app origin first (about:blank denies access).
  await page.goto('/');
  // Wait for the first boot to finish: initGame's registerVisit() saves the
  // daily store once at startup and would overwrite seeds written too early.
  await page
    .waitForFunction(() => document.querySelector('canvas') !== null && localStorage.getItem('solo-test-daily-v1') !== null, undefined, {
      timeout: 8_000,
    })
    .catch(() => undefined);
  await page.waitForTimeout(300);
  await page.evaluate((o: Required<SeedOptions>) => {
    const pad = (v: number) => String(v).padStart(2, '0');
    const dayKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const daysAgo = (n: number) => {
      const d = new Date();
      d.setDate(d.getDate() - n);
      return dayKey(d);
    };
    localStorage.setItem('solo-test-locale-v1', o.locale);
    localStorage.setItem('solo-test-profile-v1', JSON.stringify({ version: 1, name: 'Testci' }));
    const levels: Record<string, unknown> = {};
    for (let i = 1; i <= o.starredLevels; i++) {
      levels[String(i)] = { bestPegs: 1, bestScore: 100, cleared: true, rewarded: true, stars: 3 };
    }
    localStorage.setItem(
      'solo-test-progress-v1',
      JSON.stringify({ version: 1, currentChapter: o.chapter, unlockedChapter: o.unlocked, xp: 0, levels })
    );
    localStorage.setItem(
      'solo-test-economy-v1',
      JSON.stringify({ version: 1, coins: o.coins, inventory: o.inventory, lastDailyReward: null })
    );
    localStorage.setItem('solo-test-joker-seen-v1', JSON.stringify(o.seenJokers));
    if (o.onboardingSeen) localStorage.setItem('solo-test-onboarding-v1', 'seen');
    else localStorage.removeItem('solo-test-onboarding-v1');
    localStorage.removeItem('solo-test-missions-v1');
    localStorage.removeItem('solo-test-hint-v1');
    if (o.dailyStreakDays > 0) {
      const history: Record<string, unknown> = {};
      for (let n = 1; n <= o.dailyStreakDays; n++) {
        history[daysAgo(n)] = { date: daysAgo(n), scenarioId: 'mastery', stars: 2, remaining: 2, score: 1000, passed: true };
      }
      localStorage.setItem(
        'solo-test-daily-v1',
        JSON.stringify({
          version: 1,
          lastPlayed: daysAgo(1),
          streak: o.dailyStreakDays,
          wins: o.dailyStreakDays,
          bestStars: 2,
          history,
          rewards: {},
          freezes: 0,
          frozenDays: [],
          lastSeen: daysAgo(0),
          lastComeback: null,
        })
      );
    } else {
      localStorage.removeItem('solo-test-daily-v1');
    }
  }, {
    chapter: 1,
    unlocked: 84,
    coins: 200,
    starredLevels: 0,
    onboardingSeen: true,
    dailyStreakDays: 0,
    locale: 'tr',
    inventory: {},
    seenJokers: ['rocket', 'bomb', 'magnet', 'shield', 'reverse', 'extra-move', 'sweep', 'combo', 'portal'],
    ...opts,
  } as Required<SeedOptions>);
}

/** Open the game and inject input/debug helpers onto window. */
export async function loadGame(page: Page, url = '/', expectOverlay = 'menu'): Promise<void> {
  await page.goto(url);
  await page.waitForSelector('canvas');
  await page.evaluate(async () => {
    const w = window as unknown as Record<string, unknown>;
    const url = performance
      .getEntriesByType('resource')
      .map(e => e.name)
      .filter(n => n.includes('game-scene'))[0];
    const mod = (await import(url)) as Record<string, unknown>;
    w.__mod = mod;
    w.__dbg = () => (mod.getDebugState as () => unknown)();
    w.__ui = () => (mod.getUiDebug as () => unknown)();
    w.__sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
    w.__clickSlow = async (gx: number, gy: number) => {
      const canvas = document.querySelector('canvas')!;
      const rect = canvas.getBoundingClientRect();
      const scr = ((mod.getDebugState as () => { screen: { width: number; height: number } })()).screen;
      const x = rect.left + gx * (rect.width / scr.width);
      const y = rect.top + gy * (rect.height / scr.height);
      const fire = (type: string, buttons: number) =>
        canvas.dispatchEvent(
          new PointerEvent(type, { clientX: x, clientY: y, bubbles: true, cancelable: true, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons })
        );
      fire('pointerdown', 1);
      await new Promise(r => setTimeout(r, 140));
      fire('pointerup', 0);
      fire('click', 0);
    };
    w.__clickTile = async (tx: number, ty: number) => {
      const d = (mod.getDebugState as () => { layout: { startX: number; startY: number; step: number; tileSize: number } })();
      const L = d.layout;
      await (w.__clickSlow as (x: number, y: number) => Promise<void>)(
        L.startX + tx * L.step + L.tileSize / 2,
        L.startY + ty * L.step + L.tileSize / 2
      );
    };
  });
  await expect
    .poll(() => page.evaluate(() => (window as any).__dbg().overlay), { timeout: 15_000 })
    .toBe(expectOverlay);
}

export const dbg = (page: Page) => page.evaluate(() => (window as any).__dbg());
export const ui = (page: Page) => page.evaluate(() => (window as any).__ui());

/** Click the overlay UIButton whose label includes the needle. */
export async function clickOverlay(page: Page, needle: string): Promise<boolean> {
  return page.evaluate(async (n: string) => {
    const w = window as any;
    const u = w.__ui();
    const btn = u.overlay.find((o: any) => o.label && o.label.includes(n));
    if (!btn) return false;
    await w.__clickSlow(btn.x + btn.width / 2, btn.y + btn.height / 2);
    return true;
  }, needle);
}

/** Click a HUD button exposed by getUiDebug (menu/hint/undo/...). */
export async function clickHud(page: Page, key: string): Promise<void> {
  await page.evaluate(async (k: string) => {
    const w = window as any;
    const b = w.__ui()[k];
    await w.__clickSlow(b.x + b.width / 2, b.y + b.height / 2);
  }, key);
}

export async function clickTile(page: Page, x: number, y: number): Promise<void> {
  await page.evaluate(
    async ([tx, ty]: [number, number]) => {
      await (window as any).__clickTile(tx, ty);
    },
    [x, y]
  );
}

export async function waitCountdownDone(page: Page): Promise<void> {
  await page.waitForFunction(() => (window as any).__dbg().countdown === 0, undefined, { timeout: 20_000 });
}

export async function launchFromMenu(page: Page): Promise<void> {
  const clicked = (await clickOverlay(page, 'OYNA')) || (await clickOverlay(page, 'PLAY'));
  expect(clicked).toBe(true);
  await waitCountdownDone(page);
}

/** Play one legal jump (the first valid move) and wait for the animation. */
export async function playFirstMove(page: Page): Promise<{ from: any; to: any }> {
  const move = await page.evaluate(async () => {
    const w = window as any;
    const d = w.__dbg();
    const mv = d.validMoves[0];
    await w.__clickTile(mv.from.x, mv.from.y);
    await w.__sleep(250);
    await w.__clickTile(mv.to.x, mv.to.y);
    for (let i = 0; i < 40 && w.__dbg().animating; i++) await w.__sleep(200);
    return mv;
  });
  return move;
}
