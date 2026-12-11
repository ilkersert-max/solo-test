import { expect, test } from '@playwright/test';
import { clickHud, clickOverlay, dbg, loadGame, seedSave, ui } from './helpers';

async function openMissions(page: any): Promise<void> {
  expect(await clickOverlay(page, 'Görevler')).toBe(true);
  await page.waitForTimeout(400);
}

test('weekly missions claim rewards and the weekly chest', async ({ page }) => {
  await seedSave(page);
  await loadGame(page);
  // Seed this week's three missions as complete.
  const seeded = await page.evaluate(async () => {
    const missions = await import('/src/core/missions.ts');
    const key = missions.weekKey();
    const defs = missions.getWeeklyMissions(key, { chaosUnlocked: true });
    const values: Record<string, number> = {};
    for (const d of defs) values[d.metric] = d.target;
    const existing = JSON.parse(localStorage.getItem('solo-test-missions-v1') || '{}');
    existing.weekly = { period: key, values, claimed: {}, chestClaimed: false };
    localStorage.setItem('solo-test-missions-v1', JSON.stringify(existing));
    return defs.map(d => d.rewardCoins);
  });
  await loadGame(page);
  const coinsBefore = (await dbg(page)).economy.coins;
  await openMissions(page);
  expect(await clickOverlay(page, 'Haftalık')).toBe(true);
  await page.waitForTimeout(400);

  // Claim all three (retry once if a re-render eats a click).
  for (let attempt = 0; attempt < 6; attempt++) {
    const labels = (await ui(page)).overlay.filter((o: any) => o.label).map((o: any) => o.label);
    if (!labels.some((l: string) => l.includes('🎁 Al'))) break;
    expect(await clickOverlay(page, '🎁 Al')).toBe(true);
    await page.waitForTimeout(400);
  }
  expect(await clickOverlay(page, '+150')).toBe(true);
  await page.waitForTimeout(400);

  const d = await dbg(page);
  const expected = seeded.reduce((a: number, b: number) => a + b, 0) + 150;
  expect(d.economy.coins - coinsBefore).toBe(expected);
  expect(d.missions.weekly.every((m: any) => m.claimed)).toBe(true);
  expect(d.missions.weeklyChestClaimed).toBe(true);
});

test('season track tier claim pays coins', async ({ page }) => {
  await seedSave(page, { starredLevels: 10 }); // 30 stars -> tiers 1..3 unlocked
  await loadGame(page);
  const coinsBefore = (await dbg(page)).economy.coins;
  await openMissions(page);
  expect(await clickOverlay(page, 'Sezon Yolu')).toBe(true);
  await page.waitForTimeout(400);
  const texts = (await ui(page)).overlay.filter((o: any) => o.text).map((o: any) => o.text);
  expect(texts.some((t: string) => t.includes('Katman 1'))).toBe(true);
  expect(await clickOverlay(page, '🎁 Al')).toBe(true);
  await page.waitForTimeout(400);
  const d = await dbg(page);
  expect(d.economy.coins - coinsBefore).toBe(20);
  expect(d.missions.season.claimedTiers).toContain(1);
});

test('streak freeze purchase spends coins and stocks one freeze', async ({ page }) => {
  await seedSave(page, { coins: 200, dailyStreakDays: 3 });
  await loadGame(page);
  expect(await clickOverlay(page, 'Günün Tahtası')).toBe(true);
  await page.waitForTimeout(400);
  const labels = (await ui(page)).overlay.filter((o: any) => o.label).map((o: any) => o.label);
  expect(labels.some((l: string) => l.includes('Seri Koruma Al'))).toBe(true);
  // Poll with re-clicks: under full-suite load a click can race the render.
  await expect
    .poll(
      async () => {
        if ((await dbg(page)).daily.freezes === 1) return 1;
        await clickOverlay(page, 'Seri Koruma');
        await page.waitForTimeout(500);
        return (await dbg(page)).daily.freezes;
      },
      { timeout: 20_000 }
    )
    .toBe(1);
  const d = await dbg(page);
  expect(d.economy.coins).toBe(150);
  expect(d.daily.freezes).toBe(1);
});
