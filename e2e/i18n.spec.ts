import { expect, test } from '@playwright/test';
import { clickOverlay, dbg, launchFromMenu, loadGame, seedSave, ui } from './helpers';

test('english locale renders the full UI in English', async ({ page }) => {
  await seedSave(page, { locale: 'en' });
  await loadGame(page);

  const labels = (await ui(page)).overlay.filter((o: any) => o.label).map((o: any) => o.label);
  expect(labels.some((l: string) => l.includes('PLAY'))).toBe(true);
  expect(labels.some((l: string) => l.includes('OYNA'))).toBe(false);
  expect(labels.some((l: string) => l.includes('Missions'))).toBe(true);
  await page.screenshot({ path: 'test-results/en-menu.png' });

  await launchFromMenu(page);
  const u = await ui(page);
  expect(u.feedback.hudInfoFull).toContain('Goal ≤5');
  const d = await dbg(page);
  expect(d.countdown).toBe(0);
});

test('settings language row switches EN back to TR', async ({ page }) => {
  await seedSave(page, { locale: 'en' });
  await loadGame(page);
  expect(await clickOverlay(page, 'Settings')).toBe(true);
  await page.waitForTimeout(400);
  const texts = (await ui(page)).overlay.filter((o: any) => o.text).map((o: any) => o.text);
  expect(texts.some((t: string) => t.includes('Language'))).toBe(true);
  const labels = (await ui(page)).overlay.filter((o: any) => o.label).map((o: any) => o.label);
  const langBtn = labels.find(l => l === 'English');
  expect(langBtn).toBeTruthy();
  expect(await clickOverlay(page, 'English')).toBe(true);
  await page.waitForTimeout(500);
  const closeBtn = (await ui(page)).overlay.find((o: any) => o.label === '✕');
  expect(closeBtn).toBeTruthy();
  expect(await clickOverlay(page, '✕')).toBe(true);
  await page.waitForTimeout(400);
  const menuLabels = (await ui(page)).overlay.filter((o: any) => o.label).map((o: any) => o.label);
  expect(menuLabels.some((l: string) => l.includes('OYNA'))).toBe(true);
});
