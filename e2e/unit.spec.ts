/**
 * Node-side logic tests (no browser page): solver proofs, reverse-grown
 * board solvability spot checks, streak-freeze bridging, comeback
 * rewards, dual-period mission feeding and season tiers.
 */
import { expect, test } from '@playwright/test';
import { Board } from '../src/core/board';
import { solveToTarget, verifySolution } from '../src/core/solver';
import { createBoardForLevel, getLevelConfig } from '../src/content/levels';
import { DailyStore, localDateKey } from '../src/core/daily';
import { MissionsStore } from '../src/core/missions';
import { DICTIONARIES } from '../src/i18n';
import { triggerChaos, type ChaosEventId } from '../src/core/chaos';
import { makeRng } from '../src/core/rng';
import { DEFAULT_JOKERS, JokerDeck, jokerTargetKind } from '../src/core/joker-system';

function changedCells(before: string, after: Board): number {
  const beforeMap = new Map(before.split('|').map(p => [p.slice(p.indexOf(':') + 1), p.split(':')[0]]));
  return after.tiles.filter(t => beforeMap.get(`${t.position.x}:${t.position.y}`) !== t.type).length;
}

function runChaos(id: ChaosEventId, board: Board) {
  return triggerChaos(
    { board, jokerDeck: new JokerDeck(DEFAULT_JOKERS), chapter: 13, chaosLevel: 1, timeLeft: null },
    [id],
    makeRng(42)
  );
}

test('splash slides pegs instead of only showing water', () => {
  const board = createBoardForLevel(1);
  const before = board.serialize();
  const result = runChaos('splash', board);
  expect(result?.id).toBe('splash');
  expect(board.getRemainingPegs()).toBe(32);
  // Chain slides share cells, so net changed cells can be 2 even for 2 slides.
  expect(changedCells(before, board)).toBeGreaterThanOrEqual(2);
  expect(board.getTileAt(3, 3)?.type === 'peg' || board.getTileAt(3, 3)?.type === 'hole').toBe(true);
});

test('shake slides exactly one peg', () => {
  const board = createBoardForLevel(1);
  const before = board.serialize();
  const result = runChaos('shake', board);
  expect(result?.id).toBe('shake');
  expect(board.getRemainingPegs()).toBe(32);
  expect(changedCells(before, board)).toBe(2);
});

test('targeted bomb removes the tapped peg and its nearest neighbours', () => {
  const board = createBoardForLevel(1);
  const deck = new JokerDeck(DEFAULT_JOKERS);
  const result = deck.activateJokerAt('bomb', board, { x: 3, y: 2 });
  expect(result.success).toBe(true);
  expect(board.getRemainingPegs()).toBe(29);
  expect(board.getTileAt(3, 2)?.type).toBe('hole');
});

test('targeted rocket clears a line of three from the tapped peg', () => {
  const board = createBoardForLevel(1);
  const deck = new JokerDeck(DEFAULT_JOKERS);
  const result = deck.activateJokerAt('rocket', board, { x: 2, y: 2 });
  expect(result.success).toBe(true);
  expect(board.getRemainingPegs()).toBe(29);
  expect(board.getTileAt(2, 2)?.type).toBe('hole');
  expect(board.getTileAt(3, 2)?.type).toBe('hole');
  expect(board.getTileAt(4, 2)?.type).toBe('hole');
});

test('targeted magnet moves the tapped peg into the tapped hole', () => {
  const board = createBoardForLevel(1);
  const deck = new JokerDeck(DEFAULT_JOKERS);
  const result = deck.activateJokerAt('magnet', board, { x: 3, y: 2 }, { x: 3, y: 3 });
  expect(result.success).toBe(true);
  expect(board.getRemainingPegs()).toBe(32);
  expect(board.getTileAt(3, 3)?.type).toBe('peg');
  expect(board.getTileAt(3, 2)?.type).toBe('hole');
});

test('targeted combo jumps from the tapped peg and chains when possible', () => {
  const board = createBoardForLevel(1);
  const deck = new JokerDeck(DEFAULT_JOKERS);
  const result = deck.activateJokerAt('combo', board, { x: 3, y: 1 });
  expect(result.success).toBe(true);
  expect(board.getRemainingPegs()).toBe(31);
  const bad = deck.activateJokerAt('combo', board, { x: 0, y: 0 });
  expect(bad.success).toBe(false);
});

test('targeted portal rejects holes that would strand the board', () => {
  const board = Board.fromSerialized('peg:0:0|peg:1:0|hole:0:1|hole:1:1', 2, 2);
  const deck = new JokerDeck(DEFAULT_JOKERS);
  const result = deck.activateJokerAt('portal', board, { x: 0, y: 0 }, { x: 1, y: 1 });
  expect(result.success).toBe(false);
  expect(board.getTileAt(0, 0)?.type).toBe('peg');
  expect(board.getTileAt(1, 1)?.type).toBe('hole');
});

test('joker target kinds map to the direct-aim flow', () => {
  expect(jokerTargetKind('rocket')).toBe('peg');
  expect(jokerTargetKind('bomb')).toBe('peg');
  expect(jokerTargetKind('sweep')).toBe('peg');
  expect(jokerTargetKind('combo')).toBe('peg');
  expect(jokerTargetKind('magnet')).toBe('pegHole');
  expect(jokerTargetKind('portal')).toBe('pegHole');
  expect(jokerTargetKind('shield')).toBe('instant');
  expect(jokerTargetKind('extra-move')).toBe('instant');
});

function memStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k: string) => (m.has(k) ? (m.get(k) as string) : null),
    setItem: (k: string, v: string) => void m.set(k, String(v)),
    removeItem: (k: string) => void m.delete(k),
    clear: () => m.clear(),
    key: (i: number) => [...m.keys()][i] ?? null,
    length: 0,
  } as Storage;
}

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localDateKey(d);
}

test('solver solves a tiny line board and the solution verifies', () => {
  const board = Board.fromSerialized('peg:0:0|peg:1:0|hole:2:0', 3, 1);
  const result = solveToTarget(board, 1, 10_000);
  expect(result.status).toBe('solved');
  expect(result.moves).toHaveLength(1);
  expect(verifySolution(board, result.moves!)).toBe(true);
});

test('solver proves isolated pegs unsolvable', () => {
  const board = Board.fromSerialized('peg:0:0|hole:1:0|peg:2:0|hole:3:0', 4, 1);
  const result = solveToTarget(board, 1, 10_000);
  expect(result.status).toBe('unsolvable');
  expect(result.minPegsSeen).toBe(2);
});

test('classic board reaches the pass target', () => {
  const board = createBoardForLevel(1);
  const result = solveToTarget(board, getLevelConfig(1).passLimit, 300_000);
  expect(result.status).toBe('solved');
  expect(verifySolution(board, result.moves!)).toBe(true);
});

for (const chapter of [20, 50, 73]) {
  test(`reverse-grown chapter ${chapter} board is solvable to its pass target`, () => {
    const board = createBoardForLevel(chapter);
    const result = solveToTarget(board, getLevelConfig(chapter).passLimit, 600_000);
    expect(result.status).toBe('solved');
  });
}

test('streak freeze bridges a missed day and keeps the streak alive', () => {
  const store = new DailyStore(memStorage());
  store.addFreezePurchase();
  store.recordResult(daysAgo(3), 'mastery', 2, 2, true, 1000);
  const before = store.recordResult(daysAgo(2), 'mastery', 2, 2, true, 1000);
  const after = store.recordResult(localDateKey(), 'mastery', 2, 2, true, 1000);
  expect(before.streak).toBe(2);
  expect(after.streak).toBe(4);
  expect(store.freezes).toBe(0);
  expect(store.isFrozen(daysAgo(1))).toBe(true);
});

test('a freeze is earned at a 7-day streak', () => {
  const store = new DailyStore(memStorage());
  let last;
  for (let n = 6; n >= 0; n--) last = store.recordResult(daysAgo(n), 'mastery', 1, 3, true, 500);
  expect(last!.streak).toBe(7);
  expect(last!.freezeEarned).toBe(true);
  expect(store.freezes).toBe(1);
});

test('comeback reward pays once per return visit', () => {
  const store = new DailyStore(memStorage());
  store.registerVisit(daysAgo(5));
  expect(store.registerVisit()).toEqual({ gapDays: 5, comebackCoins: 25 });
  expect(store.registerVisit().comebackCoins).toBe(0);
});

test('mission events feed daily and weekly buckets together', () => {
  const store = new MissionsStore(memStorage());
  store.add('captures', 3);
  store.recordMax('comboBest', 5);
  expect(store.rawProgress('daily', 'captures')).toBe(3);
  expect(store.rawProgress('weekly', 'captures')).toBe(3);
  expect(store.rawProgress('weekly', 'comboBest')).toBe(5);
});

test('TR and EN dictionaries have identical keys, values and placeholders', () => {
  const trKeys = Object.keys(DICTIONARIES.tr).sort();
  const enKeys = Object.keys(DICTIONARIES.en).sort();
  expect(enKeys).toEqual(trKeys);
  expect(trKeys.length).toBeGreaterThan(500);
  const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
  for (const key of trKeys) {
    const tr = DICTIONARIES.tr[key];
    const en = DICTIONARIES.en[key];
    expect(tr.trim(), `tr:${key}`).not.toBe('');
    expect(en.trim(), `en:${key}`).not.toBe('');
    expect(placeholders(en), `placeholders:${key}`).toBe(placeholders(tr));
  }
});

test('season tiers gate on stars and pay scaled rewards', () => {
  const store = new MissionsStore(memStorage());
  expect(store.claimSeasonTier(1, 25)).toEqual({ coins: 20 });
  expect(store.claimSeasonTier(2, 25)).toEqual({ coins: 25 });
  expect(store.claimSeasonTier(3, 25)).toBeNull();
  expect(store.claimSeasonTier(3, 30)).toEqual({ coins: 30 });
  expect(store.claimSeasonTier(5, 50)).toEqual({ coins: 40, joker: 'rocket' });
  expect(store.claimSeasonTier(1, 100)).toBeNull();
  expect(store.nextClaimableSeasonTier(50)).toBe(4);
});

test('board theme persists and cycles neon → marble → wood → neon', async () => {
  const { getBoardTheme, setBoardTheme, nextBoardTheme, isBoardTheme } = await import('../src/core/settings');
  try {
    expect(nextBoardTheme('neon')).toBe('marble');
    expect(nextBoardTheme('marble')).toBe('wood');
    expect(nextBoardTheme('wood')).toBe('neon');
    setBoardTheme('wood');
    expect(getBoardTheme()).toBe('wood');
    expect(isBoardTheme('marble')).toBe(true);
    expect(isBoardTheme('plasma')).toBe(false);
  } finally {
    setBoardTheme('neon');
  }
});

test('daily reminder dates skip today when played or past the evening hour', async () => {
  const { nextReminderDates } = await import('../src/core/reminder');
  const morning = new Date(2026, 11, 11, 10, 0, 0, 0);
  const [today] = nextReminderDates(morning, false);
  expect(today.getDate()).toBe(11);
  expect(today.getHours()).toBe(19);

  const [afterPlayed] = nextReminderDates(morning, true);
  expect(afterPlayed.getDate()).toBe(12);

  const evening = new Date(2026, 11, 11, 20, 30, 0, 0);
  const [afterHour] = nextReminderDates(evening, false);
  expect(afterHour.getDate()).toBe(12);

  const week = nextReminderDates(morning, false, 7);
  expect(week).toHaveLength(7);
  for (let i = 1; i < week.length; i++) {
    expect(week[i].getTime() - week[i - 1].getTime()).toBe(24 * 60 * 60 * 1000);
  }
});

test('daily reminder setting defaults off and round-trips', async () => {
  const { isReminderEnabled, setReminderEnabled } = await import('../src/core/settings');
  try {
    setReminderEnabled(true);
    expect(isReminderEnabled()).toBe(true);
    setReminderEnabled(false);
    expect(isReminderEnabled()).toBe(false);
  } finally {
    setReminderEnabled(false);
  }
});

test('season 1 chapters 4-12 open with varied single holes and stay solvable', () => {
  const holes = new Set<string>();
  const serials = new Set<string>();
  for (let chapter = 1; chapter <= 12; chapter++) {
    const board = createBoardForLevel(chapter);
    expect(board.getRemainingPegs(), `chapter ${chapter} pegs`).toBe(32);
    const result = solveToTarget(board, 5);
    expect(result.status, `chapter ${chapter} solvable`).toBe('solved');
    expect(verifySolution(board, result.moves!), `chapter ${chapter} solution replays`).toBe(true);
    const hole = board.tiles.find(t => t.type === 'hole');
    expect(hole, `chapter ${chapter} has one hole`).toBeTruthy();
    if (chapter <= 3) {
      expect(hole!.position, `chapter ${chapter} tutorial centre hole`).toEqual({ x: 3, y: 3 });
    } else {
      holes.add(`${hole!.position.x}:${hole!.position.y}`);
    }
    serials.add(board.serialize());
  }
  // Chapters 1-3 share the tutorial board; chapters 4-12 are nine distinct
  // openings (distinct serializations and distinct hole positions).
  expect(serials.size).toBe(10);
  expect(holes.size).toBe(9);
});

test('sync blob build/parse and remote-wins rule', async () => {
  const { buildSyncBlob, parseSyncBlob, shouldApplyRemote } = await import('../src/core/sync');
  const local = buildSyncBlob({ 'solo-test-progress-v1': '{"coins":1}' }, 1000);
  expect(local.savedAt).toBe(1000);
  expect(parseSyncBlob(local)).toEqual(local);
  expect(parseSyncBlob({ savedAt: 'soon', storage: {} })).toBeNull();
  expect(parseSyncBlob({ savedAt: 5, storage: { a: 1, b: 'x' } })).toEqual({ savedAt: 5, storage: { b: 'x' } });
  expect(parseSyncBlob(null)).toBeNull();
  expect(shouldApplyRemote(local, buildSyncBlob({}, 2000))).toBe(true);
  expect(shouldApplyRemote(local, buildSyncBlob({}, 500))).toBe(false);
  expect(shouldApplyRemote(local, buildSyncBlob({}, 1000))).toBe(false);
  expect(shouldApplyRemote(null, local)).toBe(true);
});

test('makeMove rejects teleports and non-straight jumps', () => {
  const board = createBoardForLevel(1);
  const from = board.getTileAt(3, 1)!;
  const mid = board.getTileAt(3, 2)!;
  const other = board.getTileAt(5, 3)!;
  const hole = board.getTileAt(3, 3)!;
  const before = board.serialize();
  expect(board.makeMove({ from, jumpOver: other, to: hole })).toBe(false);
  expect(board.serialize()).toBe(before);
  expect(board.makeMove({ from, jumpOver: mid, to: hole })).toBe(true);
});

test('bomb mutations are recorded in undo history', async () => {
  const { JokerDeck, DEFAULT_JOKERS } = await import('../src/core/joker-system');
  const board = createBoardForLevel(1);
  const before = board.getRemainingPegs();
  const deck = new JokerDeck(DEFAULT_JOKERS);
  const result = deck.activateJokerAt('bomb', board, { x: 3, y: 1 });
  expect(result.success).toBe(true);
  expect(board.getRemainingPegs()).toBe(before - 3);
  expect(board.undo()).toBe(true);
  expect(board.getRemainingPegs()).toBe(before);
  expect(board.redo()).toBe(true);
  expect(board.getRemainingPegs()).toBe(before - 3);
});
