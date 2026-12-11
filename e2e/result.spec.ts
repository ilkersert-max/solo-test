import { expect, test } from '@playwright/test';
import { clickOverlay, dbg, launchFromMenu, loadGame, seedSave, ui } from './helpers';

test('playing to the end shows the result, its reason, and a working share button', async ({ page }) => {
  test.setTimeout(120_000);
  await seedSave(page);
  await loadGame(page);
  await launchFromMenu(page);

  // Play Öneri-suggested moves until the level-end overlay appears.
  await page.evaluate(async () => {
    const w = window as any;
    for (let i = 0; i < 45; i++) {
      const d = w.__dbg();
      if (d.overlay === 'level-end' || d.validMoves.length === 0) break;
      if (d.animating) {
        await w.__sleep(200);
        continue;
      }
      const sugg = d.hints?.suggestion;
      const mv = sugg
        ? d.validMoves.find((m: any) => m.from.x === sugg.from.x && m.from.y === sugg.from.y && m.to.x === sugg.to.x && m.to.y === sugg.to.y)
        : d.validMoves[0];
      const move = mv ?? d.validMoves[0];
      await w.__clickTile(move.from.x, move.from.y);
      await w.__sleep(180);
      await w.__clickTile(move.to.x, move.to.y);
      for (let j = 0; j < 30 && w.__dbg().animating; j++) await w.__sleep(150);
    }
  });
  await expect
    .poll(() => page.evaluate(() => (window as any).__dbg().overlay), { timeout: 30_000 })
    .toBe('level-end');

  const d = await dbg(page);
  expect(d.result).toBeTruthy();
  const u = await ui(page);
  const labels = u.overlay.filter((o: any) => o.label).map((o: any) => o.label);
  expect(labels.some((l: string) => l.includes('📤'))).toBe(true);
  expect(labels.some((l: string) => l.includes('Tekrar'))).toBe(true);
  if (!d.result.passed) {
    expect(d.result.failReason).toContain('taş kaldı');
    const texts = u.overlay.filter((o: any) => o.text).map((o: any) => o.text);
    expect(texts.some((t: string) => t.includes('taş kaldı'))).toBe(true);
  }

  // Share: Web Share in headless Chromium usually falls back to download;
  // either way the analytics event must fire exactly once.
  expect(await clickOverlay(page, '📤')).toBe(true);
  await expect
    .poll(() => page.evaluate(() => (window as any).__dbg().analytics.counts.result_shared ?? 0), { timeout: 20_000 })
    .toBe(1);
});
