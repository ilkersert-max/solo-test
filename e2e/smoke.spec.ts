import { expect, test, type Page } from '@playwright/test';
import { dbg, loadGame, seedSave, ui, waitCountdownDone, clickOverlay } from './helpers';

test.beforeEach(async ({ page }) => {
  await seedSave(page);
});

test('menu loads without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await loadGame(page);
  await expect.poll(() => page.title()).toContain('Solo Test');
  const labels = await page.evaluate(() => (window as any).__ui().overlay.filter((o: any) => o.label).map((o: any) => o.label));
  expect(labels.some((l: string) => l.includes('OYNA'))).toBe(true);
  expect(labels.some((l: string) => l.includes('Görevler'))).toBe(true);
  expect(errors).toEqual([]);
});

test.describe('phone landscape veil', () => {
  // The veil is phone-only (short height + phone width + coarse pointer), so
  // it must be exercised under a real mobile profile, not a desktop window.
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 844, height: 390 } });

  test('phone landscape shows the rotate-to-portrait veil until dismissed', async ({ page }) => {
    await loadGame(page);
    await expect(page.locator('#rotate-hint')).toBeVisible();
    await page.click('#rotate-anyway');
    await expect(page.locator('#rotate-hint')).toBeHidden();
  });
});

/** Poll until every interactive/text overlay element lies inside a
 *  width×height screen. Pure Graphics decoration (e.g. the menu's oversized
 *  halo circles) is allowed to bleed off-screen by design. */
async function expectOverlayOnScreen(page: Page, width: number, height: number): Promise<void> {
  await expect
    .poll(
      async () => {
        const u = await ui(page);
        const content = u.overlay.filter((o: any) => o.label !== null || o.text !== null);
        return (
          content.length > 0 &&
          content.every(
            (o: any) => o.x >= -1 && o.y >= -1 && o.x + o.width <= width + 1 && o.y + o.height <= height + 1
          )
        );
      },
      { timeout: 10_000 }
    )
    .toBe(true);
}

/** Resize to a short phone-landscape viewport and wait for the rAF layout to settle. */
async function resizeToPhoneLandscape(page: Page): Promise<void> {
  await page.setViewportSize({ width: 844, height: 390 });
  await expect.poll(async () => (await dbg(page)).screen.height).toBe(390);
  await expectOverlayOnScreen(page, 844, 390);
}

test('short phone landscape keeps settings controls on screen', async ({ page }) => {
  await loadGame(page);
  await resizeToPhoneLandscape(page);
  expect(await clickOverlay(page, 'Ayarlar')).toBe(true);
  await expect.poll(async () => (await dbg(page)).overlay).toBe('settings');
  await expectOverlayOnScreen(page, 844, 390);
});

test('settings theme row cycles the board theme', async ({ page }) => {
  await loadGame(page);
  expect(await clickOverlay(page, 'Ayarlar')).toBe(true);
  await expect.poll(async () => (await dbg(page)).overlay).toBe('settings');
  expect((await ui(page)).feedback.boardTheme).toBe('neon');
  expect(await clickOverlay(page, 'Neon')).toBe(true);
  await expect.poll(async () => (await ui(page)).feedback.boardTheme).toBe('marble');
});

test('settings shows the cloud row (local mode when unconfigured)', async ({ page }) => {
  await loadGame(page);
  expect(await clickOverlay(page, 'Ayarlar')).toBe(true);
  await expect.poll(async () => (await dbg(page)).overlay).toBe('settings');
  const labels = (await ui(page)).overlay.filter((o: any) => o.label).map((o: any) => o.label);
  // Env-dependent: 'Yerel Mod' without Firebase config, 'Giriş Yap' with it.
  expect(labels.some((l: string) => l === 'Yerel Mod' || l === 'Giriş Yap')).toBe(true);
  const cloud = (await ui(page)).feedback.cloud;
  expect(typeof cloud.configured).toBe('boolean');
  if (!cloud.configured) expect(labels.some((l: string) => l === 'Yerel Mod')).toBe(true);
  expect(cloud.signedIn).toBe(false);
});

test('phone portrait HUD texts do not overlap the icon row', async ({ page }) => {
  await loadGame(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await dbg(page)).screen.height).toBe(844);
  // Let the rAF layout settle at phone size, then launch chapter 1.
  await expect
    .poll(async () => {
      const u = await ui(page);
      return u.hudTexts.chapter.y + u.hudTexts.chapter.height <= u.menu.y + 1;
    })
    .toBe(true);
  expect(await clickOverlay(page, 'OYNA')).toBe(true);
  await waitCountdownDone(page);
  const u = await ui(page);
  const overlaps = (a: any, b: any) =>
    a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
  for (const key of ['chapter', 'season', 'info', 'coin', 'target'] as const) {
    expect(overlaps(u.hudTexts[key], u.menu), `${key} vs menu button`).toBe(false);
    expect(overlaps(u.hudTexts[key], u.solution), `${key} vs solution button`).toBe(false);
  }
  // Texts own the full width in compact portrait and must not be truncated
  // to the old beside-the-icons measure ("Bölüm: 1/84", "Taş: 32 · Hedef ≤5").
  expect(u.hudTexts.chapter.width).toBeGreaterThan(70);
  expect(u.hudTexts.info.width).toBeGreaterThan(100);
});

test('delayed webfont does not clip HUD text tails', async ({ page }) => {
  test.setTimeout(120_000);
  await page.setViewportSize({ width: 390, height: 844 });
  // Orbitron must arrive well after the first Pixi measurements: with the
  // fallback font's metrics cached, HUD tails used to stay sliced
  // ("Bölüm: 29/8", "Taş: 29 · Hedef") even after the real font loaded.
  await page.route('**fonts.googleapis.com**', async r => {
    await new Promise(f => setTimeout(f, 3000));
    await r.continue();
  });
  await page.route('**fonts.gstatic.com**', async r => {
    await new Promise(f => setTimeout(f, 3000));
    await r.continue();
  });
  await seedSave(page, { chapter: 29, unlocked: 84, coins: 429 });
  await loadGame(page);
  const orbitronReady = await page
    .waitForFunction(
      () => [...document.fonts].some(f => f.family.includes('Orbitron') && f.weight === '700' && f.status === 'loaded'),
      undefined,
      { timeout: 25_000 }
    )
    .then(() => true)
    .catch(() => false);
  test.skip(!orbitronReady, 'Google Fonts unreachable in this environment');
  await page.waitForTimeout(1500); // let the font-ready re-measure settle
  expect(await clickOverlay(page, 'OYNA')).toBe(true);
  await waitCountdownDone(page);
  await page.waitForTimeout(500);
  // Ground truth is painted pixels, not bounds: count gold pixels in the
  // chapter-line tail (x>=88). Clipped rendering leaves ~23; full ~92.
  const shot = await page.screenshot();
  const tailGold = await page.evaluate(async b64 => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(88, 0, 52, 20).data;
    let n = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 180 && data[i + 1] > 130 && data[i + 2] < 180) n++;
    }
    return n;
  }, shot.toString('base64'));
  expect(tailGold).toBeGreaterThan(50);
  expect((await ui(page)).hudTexts.chapter.width).toBeGreaterThan(95);
});

test('duel link opens that date daily board with the target score', async ({ page }) => {
  await loadGame(page, '/?duel=2026-12-11&s=4321', 'daily');
  const d0 = await dbg(page);
  expect(d0.duel).toEqual({ dateKey: '2026-12-11', targetScore: 4321 });
  expect(await clickOverlay(page, 'Bugünü Oyna')).toBe(true);
  await waitCountdownDone(page);
  const d = await dbg(page);
  expect(d.duel.dateKey).toBe('2026-12-11');
  expect(d.pegs).toBeGreaterThan(0);
});

test('future duel dates are ignored', async ({ page }) => {
  await loadGame(page, '/?duel=2099-01-01&s=9999', 'menu');
  const d = await dbg(page);
  expect(d.duel).toEqual({ dateKey: null, targetScore: null });
});

test('plate texture is a full rounded square', async ({ page }) => {
  await loadGame(page);
  const samples = await page.evaluate(async () => {
    const url = performance
      .getEntriesByType('resource')
      .map(e => e.name)
      .find(n => n.includes('visuals'));
    const mod = (await import(url!)) as any;
    const canvas = mod.visuals.plate.source.resource as HTMLCanvasElement;
    const ctx = canvas.getContext('2d')!;
    const alpha = (fx: number, fy: number) =>
      ctx.getImageData(Math.floor(fx * canvas.width), Math.floor(fy * canvas.height), 1, 1).data[3];
    return {
      tl: alpha(0.12, 0.12),
      tr: alpha(0.88, 0.12),
      bl: alpha(0.12, 0.88),
      br: alpha(0.88, 0.88),
      right: alpha(0.95, 0.5),
      bottom: alpha(0.5, 0.95),
    };
  });
  for (const [name, a] of Object.entries(samples)) expect(a, name).toBeGreaterThan(128);
});

test('short phone landscape keeps daily freeze controls clear of the record line', async ({ page }) => {
  await loadGame(page);
  await resizeToPhoneLandscape(page);
  expect(await clickOverlay(page, 'Günün')).toBe(true);
  await expect.poll(async () => (await dbg(page)).overlay).toBe('daily');
  await expectOverlayOnScreen(page, 844, 390);
  const u = await ui(page);
  const record = u.overlay.find((o: any) => o.text && o.text.includes('Seri:'));
  const freezeMsg = u.overlay.find((o: any) => o.text === '');
  const freezeButton = u.overlay.find((o: any) => o.label && o.label.includes('Seri Koruma'));
  expect(record, 'daily record line').toBeTruthy();
  expect(freezeMsg, 'freeze message line').toBeTruthy();
  expect(freezeButton, 'freeze button').toBeTruthy();
  expect(freezeMsg.y).toBeGreaterThanOrEqual(record.y + record.height - 1);
  expect(freezeButton.y).toBeGreaterThanOrEqual(record.y + record.height);
});

test('short phone landscape keeps shop controls on screen', async ({ page }) => {
  await loadGame(page);
  await resizeToPhoneLandscape(page);
  expect(await clickOverlay(page, 'Market')).toBe(true);
  await expect.poll(async () => (await dbg(page)).overlay).toBe('shop');
  await expectOverlayOnScreen(page, 844, 390);
});

test('tablet landscape 1280x800 plays without the phone veil', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await loadGame(page);
  await expect(page.locator('#rotate-hint')).toBeHidden();
  expect(await clickOverlay(page, 'OYNA')).toBe(true);
  await waitCountdownDone(page);
  const d = await dbg(page);
  expect(d.overlay).toBe('none');
  expect(d.pegs).toBe(32);
  const rect = await page.evaluate(() => {
    const r = document.querySelector('canvas')!.getBoundingClientRect();
    return { width: Math.round(r.width), height: Math.round(r.height) };
  });
  expect(rect).toEqual({ width: 1280, height: 800 });
});

test('launching chapter 1 shows countdown, then target HUD and 32 pegs', async ({ page }) => {
  await loadGame(page);
  expect(await clickOverlay(page, 'OYNA')).toBe(true);
  await waitCountdownDone(page);
  const d = await dbg(page);
  expect(d.overlay).toBe('none');
  expect(d.pegs).toBe(32);
  const u = await ui(page);
  expect(u.feedback.hudInfoFull).toContain('Hedef ≤5');
});
