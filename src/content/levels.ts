/**
 * Levels & Seasons Configuration
 * 7 seasons x 12 chapters = 84 levels, with per-level targets and chaos pools.
 */

import { Board, type Position } from '../core/board';
import { makeRng, shuffleInPlace } from '../core/rng';
import type { ChaosEventId } from '../core/chaos';
import { Joker, JokerDeck, DEFAULT_JOKERS } from '../core/joker-system';
import { t } from '../i18n';

export type BoardShape = 'classic' | 'cross' | 'triangle' | 'hexagon' | 'square' | 'random' | 'star' | 'round';

export interface SeasonInfo {
  key: string;
  nameKey: string;
  sloganKey: string;
  pegCount: number;
  holeCount: number;
  boardShape: BoardShape;
  descriptionKey: string;
  jokers: Joker[];
  emoji: string;
}

export interface LevelConfig {
  chapter: number;
  seasonKey: string;
  indexInSeason: number;
  title: string;
  emoji: string;
  passLimit: number;
  timeLimit: number | null;
  chaosLevel: number;
  chaosPool: ChaosEventId[];
}

export const SEASON_JOKER_DECKS: Record<string, Joker[]> = {
  s1: DEFAULT_JOKERS.slice(0, 2),
  s2: DEFAULT_JOKERS.slice(0, 4),
  s3: [...DEFAULT_JOKERS.slice(0, 5), DEFAULT_JOKERS[8]],
  s4: [...DEFAULT_JOKERS.slice(0, 6), DEFAULT_JOKERS[6], DEFAULT_JOKERS[8]],
  s5: [DEFAULT_JOKERS[0], DEFAULT_JOKERS[2], DEFAULT_JOKERS[7], DEFAULT_JOKERS[8], DEFAULT_JOKERS[6]],
  s6: [DEFAULT_JOKERS[1], DEFAULT_JOKERS[7], DEFAULT_JOKERS[8], DEFAULT_JOKERS[6], DEFAULT_JOKERS[3]],
  s7: [
    DEFAULT_JOKERS[0],
    DEFAULT_JOKERS[2],
    DEFAULT_JOKERS[7],
    DEFAULT_JOKERS[8],
    DEFAULT_JOKERS[6],
    DEFAULT_JOKERS[5],
  ],
};

export const SEASONS: Record<string, SeasonInfo> = {
  s1: { key: 's1', nameKey: 'season.s1.name', sloganKey: 'season.s1.slogan', pegCount: 32, holeCount: 17, boardShape: 'classic', descriptionKey: 'season.s1.description', jokers: SEASON_JOKER_DECKS.s1, emoji: '🌱' },
  s2: { key: 's2', nameKey: 'season.s2.name', sloganKey: 'season.s2.slogan', pegCount: 30, holeCount: 19, boardShape: 'triangle', descriptionKey: 'season.s2.description', jokers: SEASON_JOKER_DECKS.s2, emoji: '🌤️' },
  s3: { key: 's3', nameKey: 'season.s3.name', sloganKey: 'season.s3.slogan', pegCount: 29, holeCount: 20, boardShape: 'hexagon', descriptionKey: 'season.s3.description', jokers: SEASON_JOKER_DECKS.s3, emoji: '🌀' },
  s4: { key: 's4', nameKey: 'season.s4.name', sloganKey: 'season.s4.slogan', pegCount: 28, holeCount: 21, boardShape: 'square', descriptionKey: 'season.s4.description', jokers: SEASON_JOKER_DECKS.s4, emoji: '🎭' },
  s5: { key: 's5', nameKey: 'season.s5.name', sloganKey: 'season.s5.slogan', pegCount: 27, holeCount: 22, boardShape: 'random', descriptionKey: 'season.s5.description', jokers: SEASON_JOKER_DECKS.s5, emoji: '🔥' },
  s6: { key: 's6', nameKey: 'season.s6.name', sloganKey: 'season.s6.slogan', pegCount: 26, holeCount: 23, boardShape: 'star', descriptionKey: 'season.s6.description', jokers: SEASON_JOKER_DECKS.s6, emoji: '🏆' },
  s7: { key: 's7', nameKey: 'season.s7.name', sloganKey: 'season.s7.slogan', pegCount: 30, holeCount: 39, boardShape: 'round', descriptionKey: 'season.s7.description', jokers: SEASON_JOKER_DECKS.s7, emoji: '⭕' },
};

/**
 * Season slogan translation keys by season key (e.g. SEASON_SLOGANS.s1 ===
 * 'season.s1.slogan'). Resolve with t(SEASON_SLOGANS[key]) or getSeasonSlogan(key).
 */
export const SEASON_SLOGANS: Record<string, string> = Object.fromEntries(
  Object.values(SEASONS).map(s => [s.key, s.sloganKey])
);

/**
 * Localized season text. `key` is normally a season key ('s1'...'s7'); a raw
 * translation key (e.g. 'season.s1.name') is also accepted and passed to t().
 */
export function getSeasonName(key: string): string {
  return t(SEASONS[key]?.nameKey ?? key);
}

export function getSeasonSlogan(key: string): string {
  return t(SEASONS[key]?.sloganKey ?? key);
}

export function getSeasonDescription(key: string): string {
  return t(SEASONS[key]?.descriptionKey ?? key);
}

export const TOTAL_CHAPTERS = 84;

/** Pass targets per season, calibrated by solver + policy audit (see level-audit.ts). */
const PASS_LIMIT_BY_SEASON: Record<string, number> = {
  s1: 5,
  s2: 5,
  s3: 5,
  s4: 5,
  s5: 4,
  s6: 4,
  s7: 4,
};

export function clampChapter(chapter: number): number {
  const value = Number.isFinite(chapter) ? Math.floor(chapter) : 1;
  return Math.max(1, Math.min(TOTAL_CHAPTERS, value));
}

export function getSeasonKey(chapter: number): string {
  return `s${Math.ceil(clampChapter(chapter) / 12)}`;
}

// 84 levels: [seasonKey, globalChapter]
export const LEVEL_PROGRESSION: Array<[string, number]> = Array.from(
  { length: TOTAL_CHAPTERS },
  (_, i) => [getSeasonKey(i + 1), i + 1] as [string, number]
);

export function getSeasonForChapter(chapter: number): SeasonInfo {
  const key = getSeasonKey(chapter);
  return SEASONS[key] || SEASONS.s1;
}

const CHAOS_POOLS: Record<string, ChaosEventId[]> = {
  s1: [],
  s2: ['shake', 'splash', 'ghost'],
  s3: ['shake', 'mirrorJoke', 'storm', 'ghost', 'gift'],
  s4: ['blackhole', 'luckCut', 'freeze', 'gift', 'storm', 'teleport'],
  s5: ['blackhole', 'pickpocket', 'timeThief', 'tornado', 'freeze', 'gift', 'coinRain', 'timeGift'],
  s6: ['blackhole', 'pickpocket', 'timeThief', 'tornado', 'mirrorJoke', 'freeze', 'gift', 'splash', 'jokerGift', 'teleport'],
  s7: ['tornado', 'teleport', 'coinRain', 'timeGift', 'jokerGift', 'freeze', 'storm', 'blackhole'],
};

export function getLevelConfig(chapter: number): LevelConfig {
  const value = clampChapter(chapter);
  const season = getSeasonForChapter(value);
  const indexInSeason = ((value - 1) % 12) + 1;

  return {
    chapter: value,
    seasonKey: season.key,
    indexInSeason,
    title: `${season.emoji} ${t(season.nameKey)} · ${indexInSeason}`,
    emoji: season.emoji,
    // Calibrated from the solver/policy audit (core/level-audit.ts): the old
    // 5/4/3/2 bands left sparse late-season boards at ~0% human-policy pass
    // rates. Bands now follow season geometry/chaos pressure instead.
    passLimit: PASS_LIMIT_BY_SEASON[season.key] ?? 5,
    timeLimit: value >= 67 ? 75 : value >= 61 ? 90 : value >= 49 ? 120 : null,
    chaosLevel: value <= 12 ? 0 : value <= 24 ? 1 : value <= 48 ? 2 : 3,
    chaosPool: CHAOS_POOLS[season.key] ?? [],
  };
}

/** 1 peg = 3 stars, 2 pegs = 2 stars, up to passLimit = 1 star. */
export function starsForResult(remainingPegs: number, passLimit: number): number {
  if (remainingPegs <= 1) return 3;
  if (remainingPegs === 2) return 2;
  if (remainingPegs <= passLimit) return 1;
  return 0;
}

export function coinsForStars(stars: number): number {
  if (stars >= 3) return 15;
  if (stars === 2) return 10;
  if (stars === 1) return 6;
  return 0;
}

const SEASON_ONE_SLOGANS: string[] = [
  'slogan.s1.1',
  'slogan.s1.2',
  'slogan.s1.3',
  'slogan.s1.4',
  'slogan.s1.5',
  'slogan.s1.6',
  'slogan.s1.7',
  'slogan.s1.8',
  'slogan.s1.9',
  'slogan.s1.10',
  'slogan.s1.11',
  'slogan.s1.12',
];

const SEASON_FLAVOR: Record<string, string[]> = {
  s2: ['flavor.s2.1', 'flavor.s2.2', 'flavor.s2.3', 'flavor.s2.4'],
  s3: ['flavor.s3.1', 'flavor.s3.2', 'flavor.s3.3', 'flavor.s3.4'],
  s4: ['flavor.s4.1', 'flavor.s4.2', 'flavor.s4.3', 'flavor.s4.4'],
  s5: ['flavor.s5.1', 'flavor.s5.2', 'flavor.s5.3', 'flavor.s5.4'],
  s6: ['flavor.s6.1', 'flavor.s6.2', 'flavor.s6.3', 'flavor.s6.4'],
  s7: ['flavor.s7.1', 'flavor.s7.2', 'flavor.s7.3', 'flavor.s7.4'],
};

/**
 * Per-chapter slogan shown on the countdown screen and (on wide screens)
 * in the HUD. Season 1 is deliberately calm, but the lines escalate toward
 * the first chaos events in chapter 13 so the approach feels like a
 * countdown of its own; later seasons tease their next mechanic the same way.
 */
const SEASON_TEASES: Record<string, string[]> = {
  // S2 -> S3: the board stops having a reliable "north".
  s2: ['tease.s2.1', 'tease.s2.2', 'tease.s2.3'],
  // S3 -> S4: the jokes gain an owner — something starts playing back.
  s3: ['tease.s3.1', 'tease.s3.2', 'tease.s3.3'],
  // S4 -> S5: order dissolves and the clock starts visiting the game.
  s4: ['tease.s4.1', 'tease.s4.2', 'tease.s4.3'],
  // S5 -> S6: mastery season under the stars.
  s5: ['tease.s5.1', 'tease.s5.2', 'tease.s5.3'],
  // S6 -> S7: corners start disappearing.
  s6: ['tease.s6.1', 'tease.s6.2', 'tease.s6.3'],
  // S7 finale: close the circle with your best score.
  s7: ['tease.s7.1', 'tease.s7.2'],
};

export function getChapterSlogan(chapterInput: number): string {
  const chapter = clampChapter(chapterInput);
  const seasonKey = getSeasonKey(chapter);
  const indexInSeason = ((chapter - 1) % 12) + 1;

  if (seasonKey === "s1") {
    return t(SEASON_ONE_SLOGANS[indexInSeason - 1] ?? SEASON_ONE_SLOGANS[0]);
  }
  if (chapter === 84) return t('slogan.chapter-84');
  if (chapter === 13) return t('slogan.chapter-13');
  if (indexInSeason >= 10) {
    const teases = SEASON_TEASES[seasonKey];
    if (teases) return t(teases[indexInSeason - 10] ?? teases[teases.length - 1]);
  }

  const flavors = SEASON_FLAVOR[seasonKey] ?? SEASON_FLAVOR.s2;
  return t(flavors[(chapter - 1) % flavors.length] ?? flavors[0]);
}

const SIZE_BY_SHAPE: Record<BoardShape, [number, number]> = {
  classic: [7, 7],
  cross: [7, 7],
  triangle: [9, 9],
  hexagon: [7, 7],
  square: [8, 8],
  random: [7, 7],
  star: [9, 9],
  round: [9, 9],
};

function buildCells(shape: BoardShape, width: number, height: number): Position[] {
  const cells: Position[] = [];
  const cx = (width - 1) / 2;
  const cy = (height - 1) / 2;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let include = true;
      switch (shape) {
        case 'classic':
          // Traditional English board: 7x7 cross with 33 usable holes.
          include = Math.abs(x - cx) <= 1 || Math.abs(y - cy) <= 1;
          break;
        case 'cross':
          include = Math.abs(x - cx) <= 1 || Math.abs(y - cy) <= 1;
          break;
        case 'triangle':
          include = x <= y;
          break;
        case 'hexagon':
          include = Math.abs(x - cx) + Math.abs(y - cy) <= Math.max(width, height) / 2 + 0.5;
          break;
        case 'star':
          include = !(
            (x < 2 && y < 2) ||
            (x > width - 3 && y < 2) ||
            (x < 2 && y > height - 3) ||
            (x > width - 3 && y > height - 3)
          );
          break;
        case 'round': {
          const dx = x - cx;
          const dy = y - cy;
          const radius = Math.max(width, height) / 2 + 0.1;
          include = dx * dx + dy * dy <= radius * radius;
          break;
        }
        default:
          include = true;
      }
      if (include) cells.push({ x, y });
    }
  }

  const center = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  if (!cells.some(cell => cell.x === center.x && cell.y === center.y)) {
    cells.push(center);
  }
  return cells;
}

function buildBoard(width: number, height: number, cells: Position[], pegCells: Position[]): Board {
  const board = new Board(width, height, [{ type: 'hole', count: width * height }]);
  const cellKeys = new Set(cells.map(cell => `${cell.x},${cell.y}`));
  board.tiles = board.tiles.filter(tile => cellKeys.has(`${tile.position.x},${tile.position.y}`));
  board.tiles.forEach(tile => {
    tile.type = 'hole';
    tile.isSelected = false;
    tile.isRemovable = false;
  });
  for (const cell of pegCells) {
    const tile = board.getTileAt(cell.x, cell.y);
    if (tile) tile.type = 'peg';
  }
  board.selectedTile = null;
  board.rebaseHistory();
  return board;
}

const REVERSE_DIRECTIONS: Position[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

/**
 * Grow a board backwards from a small end position: a reverse jump moves a
 * peg two cells over an empty cell, leaving pegs in both the middle and the
 * landing cell. Replaying those steps forwards is a legal solution, so the
 * generated board is solvable to `finalPegs` by construction. Returns null
 * when growth stalls (caller retries with another seed / falls back).
 */
function reverseGrownPegCells(
  cells: Position[],
  pegCount: number,
  finalPegs: number,
  rng: ReturnType<typeof makeRng>
): Position[] | null {
  const cellKeys = new Set(cells.map(cell => `${cell.x},${cell.y}`));
  const pegs = new Map<string, Position>();
  const shuffled = shuffleInPlace([...cells], rng);
  for (const cell of shuffled.slice(0, Math.max(1, finalPegs))) {
    pegs.set(`${cell.x},${cell.y}`, cell);
  }

  while (pegs.size < pegCount) {
    const options: Array<{ from: Position; middle: Position; landing: Position }> = [];
    for (const peg of pegs.values()) {
      for (const dir of REVERSE_DIRECTIONS) {
        const middle = { x: peg.x + dir.x, y: peg.y + dir.y };
        const landing = { x: peg.x + 2 * dir.x, y: peg.y + 2 * dir.y };
        if (!cellKeys.has(`${middle.x},${middle.y}`) || !cellKeys.has(`${landing.x},${landing.y}`)) continue;
        if (pegs.has(`${middle.x},${middle.y}`) || pegs.has(`${landing.x},${landing.y}`)) continue;
        options.push({ from: peg, middle, landing });
      }
    }
    if (options.length === 0) return null;
    const choice = options[Math.floor(rng() * options.length)];
    pegs.delete(`${choice.from.x},${choice.from.y}`);
    pegs.set(`${choice.middle.x},${choice.middle.y}`, choice.middle);
    pegs.set(`${choice.landing.x},${choice.landing.y}`, choice.landing);
  }
  return [...pegs.values()];
}

/**
 * Verified S1 openings for chapters 4-12 (single vacancy on the classic
 * 33-hole board, all other cells filled). Chapters 6-8 solve to 2 pegs,
 * 9-12 to 1 peg, 4-5 to the pass limit — see the unit test that re-proves
 * every entry with the solver.
 */
const S1_OPENINGS: Record<number, Position> = {
  4: { x: 2, y: 0 },
  5: { x: 5, y: 4 },
  6: { x: 4, y: 4 },
  7: { x: 0, y: 2 },
  8: { x: 2, y: 6 },
  9: { x: 2, y: 2 },
  10: { x: 2, y: 4 },
  11: { x: 5, y: 2 },
  12: { x: 1, y: 2 },
};

export function createBoardForLevel(chapter: number): Board {
  const value = clampChapter(chapter);
  const season = getSeasonForChapter(value);
  const [width, height] = SIZE_BY_SHAPE[season.boardShape];
  const cells = buildCells(season.boardShape, width, height);
  const center = { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  const candidates = cells.filter(cell => !(cell.x === center.x && cell.y === center.y));
  const pegCount = Math.min(season.pegCount, candidates.length);

  // Non-classic shapes are reverse-grown so a solution to the pass target
  // exists by construction (random-hole boards were usually near-impossible
  // for a human line; see core/level-audit.ts). The classic full board is
  // already solver-verified and stays untouched. End positions vary per
  // chapter: ~30% solvable to one peg, ~30% to two, the rest to passLimit.
  if (season.boardShape !== 'classic') {
    const passLimit = getLevelConfig(value).passLimit;
    const endRng = makeRng(value * 31 + 7);
    const roll = endRng();
    const finalPegs = roll < 0.3 ? 1 : roll < 0.55 ? 2 : Math.max(2, passLimit);
    for (let attempt = 0; attempt < 24; attempt++) {
      const rng = makeRng(value * 9973 + attempt * 7919);
      const pegCells = reverseGrownPegCells(cells, pegCount, finalPegs, rng);
      if (!pegCells || pegCells.length !== pegCount) continue;
      const board = buildBoard(width, height, cells, pegCells);
      if (board.getValidMoves().length > 0) return board;
    }
  }

  // S1 chapters 4-12: varied single-hole openings on the classic board.
  // Reverse-growing to 32/33 cells dead-ends almost surely, and solver
  // checks at level-start can burn seconds, so the vacancies are baked in:
  // each was verified offline (unit tests) to solve to its chapter end count
  // (pass limit → 2 pegs → 1 peg as the season progresses). Chapters 1-3
  // keep the untouched centre-hole board as the tutorial ramp.
  if (season.key === 's1' && value > 3) {
    const vacancy = S1_OPENINGS[value];
    if (vacancy) {
      const pegCells = cells.filter(cell => !(cell.x === vacancy.x && cell.y === vacancy.y));
      const board = buildBoard(width, height, cells, pegCells);
      if (board.getValidMoves().length > 0) return board;
    }
    // Fall through to the shuffle path if the table ever goes stale.
  }

  for (let attempt = 0; attempt < 16; attempt++) {
    const rng = makeRng(value * 9973 + attempt * 7919);
    const shuffled = shuffleInPlace([...candidates], rng);
    const board = buildBoard(width, height, cells, shuffled.slice(0, pegCount));
    if (board.getValidMoves().length > 0) return board;
  }

  // Guaranteed-playable fallback: fill the shape except the centre hole.
  return buildBoard(width, height, cells, candidates);
}

/**
 * Daily boards use the traditional 7x7 cross, seeded from the date so the
 * challenge is identical for the whole day. Scenarios can remove pegs and/or
 * mirror the layout, but the result is always checked for at least one move.
 */
export function createDailyClassicBoard(
  seed: number,
  options: { removePegs?: number; mirror?: boolean } = {}
): Board {
  const width = 7;
  const height = 7;
  const cells = buildCells('classic', width, height);
  const center = { x: 3, y: 3 };
  const candidates = cells.filter(cell => !(cell.x === center.x && cell.y === center.y));
  const removed = Math.max(0, Math.min(14, Math.floor(options.removePegs ?? 0)));
  const pegCount = Math.max(14, Math.min(candidates.length, 32 - removed));

  for (let attempt = 0; attempt < 24; attempt++) {
    const rng = makeRng((seed + attempt * 7919) >>> 0);
    const shuffled = shuffleInPlace([...candidates], rng);
    let pegs = shuffled.slice(0, pegCount).map(cell => ({ ...cell }));
    if (options.mirror) {
      pegs = pegs.map(cell => ({ x: width - 1 - cell.x, y: cell.y }));
    }
    const board = buildBoard(width, height, cells, pegs);
    if (board.getValidMoves().length > 0) return board;
  }

  const fallback = candidates.slice(0, pegCount).map(cell => ({ ...cell }));
  const mirrored = options.mirror
    ? fallback.map(cell => ({ x: width - 1 - cell.x, y: cell.y }))
    : fallback;
  return buildBoard(width, height, cells, mirrored);
}

export function getDifficultyForChapter(chapter: number) {
  const base = chapter / 12;
  return {
    pegReduction: Math.max(1, Math.floor(base * 2)),
    jokerFrequency: Math.min(1, 0.1 + base * 0.15),
  };
}

export function startNewGame(chapter = 1): {
  board: Board;
  jokerDeck: JokerDeck;
  seasonInfo: SeasonInfo;
  config: LevelConfig;
} {
  const value = clampChapter(chapter);
  const seasonInfo = getSeasonForChapter(value);
  const config = getLevelConfig(value);
  const board = createBoardForLevel(value);
  const jokerDeck = new JokerDeck(seasonInfo.jokers);
  return { board, jokerDeck, seasonInfo, config };
}

export type { Joker };
export { JokerDeck, DEFAULT_JOKERS };
