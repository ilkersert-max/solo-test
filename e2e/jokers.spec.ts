import { expect, test } from '@playwright/test';
import { clickOverlay, clickTile, dbg, launchFromMenu, loadGame, seedSave, ui } from './helpers';

async function tapJokerButton(page: any, labelIncludes: string): Promise<void> {
  await page.evaluate(async (needle: string) => {
    const w = window as any;
    const u = w.__ui();
    const btn = u.jokers.find((j: any) => j.label.includes(needle));
    // Joker buttons live inside an offset container: use world bounds.
    const cx = (btn.worldX ?? btn.x) + btn.width / 2;
    const cy = (btn.worldY ?? btn.y) + btn.height / 2;
    await w.__clickSlow(cx, cy);
  }, labelIncludes);
}

test('seen bomb aims directly on the board without the info screen', async ({ page }) => {
  await seedSave(page, { inventory: { bomb: 1 }, seenJokers: ['bomb'] });
  await loadGame(page);
  await launchFromMenu(page);

  await tapJokerButton(page, 'Bomba');
  await page.waitForTimeout(400);
  let d = await dbg(page);
  expect(d.overlay).toBe('none'); // no info overlay
  expect(d.status).toContain('Bomba');

  await clickTile(page, 3, 2); // bomb centre peg above the centre hole
  await expect
    .poll(() => page.evaluate(() => (window as any).__dbg().pegs), { timeout: 10_000 })
    .toBe(29);
  d = await dbg(page);
  expect(d.jokers.find((j: any) => j.type === 'bomb')?.owned).toBe(0);
});

test('first bomb use shows the guide once, then aims directly', async ({ page }) => {
  await seedSave(page, { inventory: { bomb: 1 }, seenJokers: [] });
  await loadGame(page);
  await launchFromMenu(page);

  await tapJokerButton(page, 'Bomba');
  await expect
    .poll(() => page.evaluate(() => (window as any).__dbg().overlay), { timeout: 10_000 })
    .toBe('joker-info');
  expect(await clickOverlay(page, 'Kullan')).toBe(true);
  await page.waitForTimeout(400);
  expect((await dbg(page)).overlay).toBe('none');

  await clickTile(page, 3, 2);
  await expect
    .poll(() => page.evaluate(() => (window as any).__dbg().pegs), { timeout: 10_000 })
    .toBe(29);
});
