import { expect, test } from '@playwright/test';
import { clickHud, clickTile, dbg, launchFromMenu, loadGame, playFirstMove, seedSave, ui } from './helpers';

test.beforeEach(async ({ page }) => {
  await seedSave(page);
  await loadGame(page);
  await launchFromMenu(page);
});

test('a jump removes one peg and feeds daily + weekly missions', async ({ page }) => {
  // Read the raw mission ledgers directly: today's randomly-picked mission
  // sets may not include the captures metric, but a jump must always feed
  // both periods' captures counters.
  const readCaptures = () =>
    page.evaluate(async () => {
      const url = performance
        .getEntriesByType('resource')
        .map(e => e.name)
        .find(n => n.includes('/core/missions.ts'))!;
      const mod = (await import(url)) as any;
      const store = new mod.MissionsStore();
      return { daily: store.rawProgress('daily', 'captures'), weekly: store.rawProgress('weekly', 'captures') };
    });
  const before = await readCaptures();
  await playFirstMove(page);
  const d = await dbg(page);
  expect(d.pegs).toBe(31);
  await expect
    .poll(readCaptures)
    .toEqual({ daily: before.daily + 1, weekly: before.weekly + 1 });
});

test('undo restores the peg', async ({ page }) => {
  await playFirstMove(page);
  expect((await dbg(page)).pegs).toBe(31);
  await clickHud(page, 'undo');
  await expect.poll(() => page.evaluate(() => (window as any).__dbg().pegs)).toBe(32);
});

test('hint selects the suggested move and spends one free hint', async ({ page }) => {
  const before = await dbg(page);
  const suggestion = before.hints.suggestion;
  expect(suggestion).toBeTruthy();
  expect(before.hints.freeRemaining).toBe(3);
  await clickHud(page, 'hint');
  const after = await dbg(page);
  expect(after.hints.freeRemaining).toBe(2);
  expect(after.selected).toMatchObject({ x: suggestion.from.x, y: suggestion.from.y });
});

test('watching the solution plays solver moves without scoring, and a tap hands control back', async ({ page }) => {
  await clickHud(page, 'solution');
  await expect.poll(async () => (await ui(page)).feedback.solution.playing).toBe(true);
  await expect.poll(async () => (await dbg(page)).pegs).toBeLessThan(32);
  // Watching earns no capture progress (playback suppresses scoring/missions).
  const during = await dbg(page);
  expect(during.missions.daily.find((m: any) => m.metric === 'captures')?.progress ?? 0).toBe(0);
  // Tap the board to take over from the current position.
  await page.mouse.click(500, 350);
  await expect.poll(async () => (await ui(page)).feedback.solution.playing).toBe(false);
});

test('keyboard navigation selects a peg and jumps it', async ({ page }) => {
  const move = (await dbg(page)).validMoves[0];
  const keys: string[] = [];
  const cur = { x: 3, y: 3 }; // classic board centre: keyboard cursor starts here
  const goTo = (t: { x: number; y: number }) => {
    while (cur.x < t.x) { keys.push('ArrowRight'); cur.x++; }
    while (cur.x > t.x) { keys.push('ArrowLeft'); cur.x--; }
    while (cur.y < t.y) { keys.push('ArrowDown'); cur.y++; }
    while (cur.y > t.y) { keys.push('ArrowUp'); cur.y--; }
  };
  goTo(move.from);
  keys.push('Enter');
  goTo(move.to);
  keys.push('Enter');
  for (const key of keys) await page.keyboard.press(key);
  await expect.poll(async () => (await dbg(page)).pegs).toBe(31);
});

test('dead-end warning fires after a losing move', async ({ page }) => {
  // Watch the solver, take over mid-line, then play a move the solver proves
  // can no longer reach the pass target — the warning verdict must flip.
  // The takeover position varies with timing, so loop: resume playback and
  // retry the search until a losing move exists (it always does late-game).
  let losing: { from: { x: number; y: number }; to: { x: number; y: number } } | null = null;
  const pegTargets = [16, 13, 11, 9];
  for (let round = 0; round < pegTargets.length && !losing; round++) {
    await clickHud(page, 'solution');
    await expect.poll(async () => (await ui(page)).feedback.solution.playing).toBe(true);
    await expect
      .poll(async () => (await dbg(page)).pegs, { timeout: 30_000 })
      .toBeLessThanOrEqual(pegTargets[round]);
    await page.mouse.click(500, 350);
    await expect.poll(async () => (await ui(page)).feedback.solution.playing).toBe(false);
    losing = await page.evaluate(async () => {
      const w = window as any;
      const d = w.__dbg();
      const entries = performance.getEntriesByType('resource').map(e => e.name);
      const findUrl = (frag: string) => entries.find(n => n.includes(frag))!;
      const solver = (await import(findUrl('/core/solver.ts'))) as any;
      const levels = (await import(findUrl('/content/levels.ts'))) as any;
      const board = levels.createBoardForLevel(1);
      for (const t of d.tiles) {
        const tile = board.getTileAt(t.x, t.y);
        if (tile) tile.type = t.type;
      }
      for (const m of board.getValidMoves()) {
        const sim = board.clone();
        const f = sim.getTileAt(m.from.position.x, m.from.position.y)!;
        const j = sim.getTileAt(m.jumpOver.position.x, m.jumpOver.position.y)!;
        const t = sim.getTileAt(m.to.position.x, m.to.position.y)!;
        if (!sim.makeMove({ from: f, jumpOver: j, to: t })) continue;
        if (solver.solveToTarget(sim, d.config.passLimit, 120_000).status === 'unsolvable') {
          return { from: m.from.position, to: m.to.position };
        }
      }
      return null;
    });
  }
  expect(losing, 'a losing move exists from a takeover position').toBeTruthy();
  await clickTile(page, losing!.from.x, losing!.from.y);
  await page.waitForTimeout(300);
  await clickTile(page, losing!.to.x, losing!.to.y);
  await expect.poll(async () => (await ui(page)).feedback.deadEnd).toBe('lost');
});

test('tutorial gates wrong tiles and completes on the guided move', async ({ page }) => {
  // Fresh profile (no onboarding flag): reseed and reload into the tutorial.
  await seedSave(page, { onboardingSeen: false });
  await loadGame(page);
  const { clickOverlay } = await import('./helpers');
  expect(await clickOverlay(page, 'OYNA')).toBe(true);
  await page.waitForFunction(() => (window as any).__dbg().countdown === 0, undefined, { timeout: 20_000 });
  expect((await dbg(page)).tutorial.phase).toBe('select');

  // Wrong (non-movable) peg: rejected, nothing selected.
  await page.evaluate(async () => {
    const w = window as any;
    const d = w.__dbg();
    const fromKeys = new Set(d.validMoves.map((m: any) => `${m.from.x}:${m.from.y}`));
    const peg = d.tiles.find((t: any) => t.type === 'peg' && !fromKeys.has(`${t.x}:${t.y}`));
    await w.__clickTile(peg.x, peg.y);
  });
  let d = await dbg(page);
  expect(d.tutorial.phase).toBe('select');
  expect(d.selected).toBeNull();

  // Correct peg -> target step; the (single) ringed hole completes the move.
  // Note: on the classic opening board the centre is the only hole, so there
  // is no wrong hole to probe here — the wrong-peg gate above covers step 1.
  const mv = (await dbg(page)).validMoves[0];
  await clickTile(page, mv.from.x, mv.from.y);
  await expect.poll(() => page.evaluate(() => (window as any).__dbg().tutorial.phase)).toBe('target');
  d = await dbg(page);
  expect(d.selected).toMatchObject({ x: mv.from.x, y: mv.from.y });
  expect(d.pegs).toBe(32);

  await clickTile(page, mv.to.x, mv.to.y);
  await expect.poll(() => page.evaluate(() => (window as any).__dbg().tutorial.phase), { timeout: 15_000 }).toBe('done');
  d = await dbg(page);
  expect(d.pegs).toBe(31);
  expect(d.tutorial.onboardingSeen).toBe(true);
});
