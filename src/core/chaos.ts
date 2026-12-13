/**
 * Chaos events - short, surprising twists layered on top of the core rules.
 * Events are pure-ish: they mutate the board only through guarded helpers and
 * report visual/state side effects back to the scene.
 */

import type { Board, Position } from './board';
import type { JokerDeck, JokerType } from './joker-system';
import { pickOne, shuffleInPlace, type Rng } from './rng';
import { t, type TranslationParams } from '../i18n';

export type ChaosEventId =
  | 'shake'
  | 'splash'
  | 'ghost'
  | 'mirrorJoke'
  | 'storm'
  | 'blackhole'
  | 'luckCut'
  | 'freeze'
  | 'gift'
  | 'tornado'
  | 'timeThief'
  | 'pickpocket'
  | 'coinRain'
  | 'timeGift'
  | 'teleport'
  | 'jokerGift';

export type ChaosEffect = 'none' | 'shake' | 'splash' | 'flash';

export interface ChaosContext {
  board: Board;
  jokerDeck: JokerDeck;
  chapter: number;
  chaosLevel: number;
  timeLeft: number | null;
}

interface ChaosOutcome {
  messageKey: string;
  messageParams?: TranslationParams;
  effect?: ChaosEffect;
  timeDelta?: number;
  coinDelta?: number;
  freezeAt?: Position | null;
  giftHole?: Position | null;
  /** Joker whose button state changed (luckCut / jokerGift), for highlight animation. */
  jokerType?: JokerType | null;
}

export interface ChaosResult {
  id: ChaosEventId;
  name: string;
  icon: string;
  message: string;
  effect: ChaosEffect;
  timeDelta: number;
  coinDelta: number;
  freezeAt: Position | null;
  giftHole: Position | null;
  jokerType: JokerType | null;
}

interface ChaosDefinition {
  id: ChaosEventId;
  nameKey: string;
  icon: string;
  descriptionKey: string;
  apply(context: ChaosContext): ChaosOutcome | null;
}

function pegsOf(board: Board) {
  return board.tiles.filter(t => t.type === 'peg');
}

function holesOf(board: Board) {
  return board.tiles.filter(t => t.type === 'hole');
}

/** Apply a board mutation only when it leaves a playable position. */
function safeBoardChange(board: Board, change: () => void): boolean {
  const before = board.capture();
  const beforeSerialized = board.serialize();
  change();
  if (board.getRemainingPegs() < 2 || board.getValidMoves().length === 0) {
    board.restore(before);
    return false;
  }
  if (board.serialize() !== beforeSerialized) board.pushHistory();
  return true;
}

function setTypes(board: Board, positions: Position[], type: 'peg' | 'hole'): void {
  for (const pos of positions) {
    const tile = board.getTileAt(pos.x, pos.y);
    if (tile) tile.type = type;
  }
}

const ORTHOGONAL_DIRECTIONS: Position[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

/**
 * Slide up to `count` pegs into adjacent holes (no captures). Each peg moves
 * at most once per event and the whole change is rolled back when the board
 * would be left unplayable — used by shake/splash so the joke has teeth.
 */
function slidePegs(board: Board, count: number): boolean {
  let slid = 0;
  const ok = safeBoardChange(board, () => {
    const movedTo = new Set<string>();
    const candidates = shuffleInPlace(pegsOf(board), Math.random);
    for (const peg of candidates) {
      if (slid >= count) break;
      if (peg.type !== 'peg') continue;
      if (movedTo.has(`${peg.position.x}:${peg.position.y}`)) continue;
      const dirs = shuffleInPlace([...ORTHOGONAL_DIRECTIONS], Math.random);
      for (const dir of dirs) {
        const hole = board.getTileAt(peg.position.x + dir.x, peg.position.y + dir.y);
        if (hole && hole.type === 'hole') {
          peg.type = 'hole';
          hole.type = 'peg';
          movedTo.add(`${hole.position.x}:${hole.position.y}`);
          slid++;
          break;
        }
      }
    }
  });
  return ok && slid > 0;
}

const DEFINITIONS: ChaosDefinition[] = [
  {
    id: 'shake',
    nameKey: 'chaos.shake.name',
    icon: '📷',
    descriptionKey: 'chaos.shake.description',
    apply: context =>
      slidePegs(context.board, 1)
        ? { messageKey: 'chaos.shake.message', effect: 'shake' }
        : null,
  },
  {
    id: 'splash',
    nameKey: 'chaos.splash.name',
    icon: '💦',
    descriptionKey: 'chaos.splash.description',
    apply: context =>
      slidePegs(context.board, 2 + (Math.random() < 0.5 ? 1 : 0))
        ? { messageKey: 'chaos.splash.message', effect: 'splash' }
        : null,
  },
  {
    id: 'ghost',
    nameKey: 'chaos.ghost.name',
    icon: '👻',
    descriptionKey: 'chaos.ghost.description',
    apply: context => {
      const candidates = pegsOf(context.board);
      if (candidates.length <= 2) return null;
      const rng = Math.random;
      const shuffled = shuffleInPlace([...candidates], rng);
      for (const peg of shuffled) {
        const ok = safeBoardChange(context.board, () => {
          peg.type = 'hole';
        });
        if (ok) return { messageKey: 'chaos.ghost.message', effect: 'flash' };
      }
      return null;
    },
  },
  {
    id: 'mirrorJoke',
    nameKey: 'chaos.mirrorJoke.name',
    icon: '🪞',
    descriptionKey: 'chaos.mirrorJoke.description',
    apply: context => {
      const board = context.board;
      const pegPositions = pegsOf(board).map(t => ({ ...t.position }));
      const ok = safeBoardChange(board, () => {
        setTypes(board, board.tiles.map(t => ({ ...t.position })), 'hole');
        const mirrored = pegPositions.map(p => ({ x: board.width - 1 - p.x, y: p.y }));
        setTypes(board, mirrored, 'peg');
      });
      return ok ? { messageKey: 'chaos.mirrorJoke.message', effect: 'flash' } : null;
    },
  },
  {
    id: 'storm',
    nameKey: 'chaos.storm.name',
    icon: '🌪️',
    descriptionKey: 'chaos.storm.description',
    apply: context => {
      const board = context.board;
      const tiles = shuffleInPlace([...board.tiles], Math.random);
      let swaps = 0;
      const ok = safeBoardChange(board, () => {
        for (let i = 0; i + 1 < tiles.length && swaps < 3; i += 2) {
          const a = tiles[i];
          const b = tiles[i + 1];
          if (a.type === b.type) continue;
          const tmp = a.type;
          a.type = b.type;
          b.type = tmp;
          swaps++;
        }
      });
      return ok && swaps > 0 ? { messageKey: 'chaos.storm.message', effect: 'shake' } : null;
    },
  },
  {
    id: 'blackhole',
    nameKey: 'chaos.blackhole.name',
    icon: '🕳️',
    descriptionKey: 'chaos.blackhole.description',
    apply: context => {
      const candidates = pegsOf(context.board);
      if (candidates.length <= 2) return null;
      const peg = pickOne(candidates, Math.random);
      if (!peg) return null;
      const ok = safeBoardChange(context.board, () => {
        peg.type = 'hole';
      });
      return ok ? { messageKey: 'chaos.blackhole.message', effect: 'flash' } : null;
    },
  },
  {
    id: 'luckCut',
    nameKey: 'chaos.luckCut.name',
    icon: '✂️',
    descriptionKey: 'chaos.luckCut.description',
    apply: context => {
      const disabled = context.jokerDeck.disableOne();
      return disabled
        ? {
            messageKey: 'chaos.luckCut.message',
            messageParams: { name: disabled.name },
            effect: 'flash',
            jokerType: disabled.type,
          }
        : null;
    },
  },
  {
    id: 'freeze',
    nameKey: 'chaos.freeze.name',
    icon: '🧊',
    descriptionKey: 'chaos.freeze.description',
    apply: context => {
      const peg = pickOne(pegsOf(context.board), Math.random);
      return peg ? { messageKey: 'chaos.freeze.message', freezeAt: { ...peg.position } } : null;
    },
  },
  {
    id: 'gift',
    nameKey: 'chaos.gift.name',
    icon: '🎁',
    descriptionKey: 'chaos.gift.description',
    apply: context => {
      const moves = context.board.getValidMoves();
      if (moves.length === 0) return null;
      const move = pickOne(moves, Math.random);
      return move ? { messageKey: 'chaos.gift.message', giftHole: { ...move.to.position } } : null;
    },
  },
  {
    id: 'tornado',
    nameKey: 'chaos.tornado.name',
    icon: '🌬️',
    descriptionKey: 'chaos.tornado.description',
    apply: context => {
      const board = context.board;
      const positions = shuffleInPlace(board.tiles.map(t => ({ ...t.position })), Math.random);
      const pegCount = board.getRemainingPegs();
      const ok = safeBoardChange(board, () => {
        setTypes(board, board.tiles.map(t => ({ ...t.position })), 'hole');
        setTypes(board, positions.slice(0, pegCount), 'peg');
      });
      return ok ? { messageKey: 'chaos.tornado.message', effect: 'shake' } : null;
    },
  },
  {
    id: 'timeThief',
    nameKey: 'chaos.timeThief.name',
    icon: '⏳',
    descriptionKey: 'chaos.timeThief.description',
    apply: context => {
      if (context.timeLeft === null) return null;
      return { messageKey: 'chaos.timeThief.message', timeDelta: -12, effect: 'flash' };
    },
  },
  {
    id: 'pickpocket',
    nameKey: 'chaos.pickpocket.name',
    icon: '🦹',
    descriptionKey: 'chaos.pickpocket.description',
    apply: () => ({ messageKey: 'chaos.pickpocket.message', coinDelta: -3 }),
  },
  {
    id: 'coinRain',
    nameKey: 'chaos.coinRain.name',
    icon: '🪙',
    descriptionKey: 'chaos.coinRain.description',
    apply: () => ({ messageKey: 'chaos.coinRain.message', coinDelta: 5, effect: 'flash' }),
  },
  {
    id: 'timeGift',
    nameKey: 'chaos.timeGift.name',
    icon: '⏰',
    descriptionKey: 'chaos.timeGift.description',
    apply: context => {
      if (context.timeLeft === null) return null;
      return { messageKey: 'chaos.timeGift.message', timeDelta: 15, effect: 'flash' };
    },
  },
  {
    id: 'teleport',
    nameKey: 'chaos.teleport.name',
    icon: '🌀',
    descriptionKey: 'chaos.teleport.description',
    apply: context => {
      const board = context.board;
      const pegs = pegsOf(board);
      const holes = holesOf(board);
      if (pegs.length <= 2 || holes.length === 0) return null;
      const peg = pickOne(pegs, Math.random);
      const hole = pickOne(holes, Math.random);
      if (!peg || !hole) return null;
      const ok = safeBoardChange(board, () => {
        peg.type = 'hole';
        hole.type = 'peg';
      });
      return ok ? { messageKey: 'chaos.teleport.message', effect: 'flash' } : null;
    },
  },
  {
    id: 'jokerGift',
    nameKey: 'chaos.jokerGift.name',
    icon: '🎒',
    descriptionKey: 'chaos.jokerGift.description',
    apply: context => {
      if (!context.jokerDeck.getAll().some(joker => joker.activated)) return null;
      const restored = context.jokerDeck.rewardOne();
      return restored
        ? {
            messageKey: 'chaos.jokerGift.message',
            messageParams: { icon: restored.icon, name: restored.name },
            effect: 'flash',
            jokerType: restored.type,
          }
        : null;
    },
  },
];

export const CHAOS_EVENTS: Record<ChaosEventId, ChaosDefinition> = Object.fromEntries(
  DEFINITIONS.map(def => [def.id, def])
) as Record<ChaosEventId, ChaosDefinition>;

/** Pick an event from the pool and apply it. Returns null when nothing usable remains. */
export function triggerChaos(
  context: ChaosContext,
  pool: ChaosEventId[],
  rng: Rng
): ChaosResult | null {
  const candidates = shuffleInPlace(
    pool.filter(id => Boolean(CHAOS_EVENTS[id])),
    rng
  );

  for (const id of candidates) {
    const definition = CHAOS_EVENTS[id];
    const outcome = definition.apply(context);
    if (!outcome) continue;
    return {
      id,
      name: t(definition.nameKey),
      icon: definition.icon,
      message: t(outcome.messageKey, outcome.messageParams),
      effect: outcome.effect ?? 'none',
      timeDelta: outcome.timeDelta ?? 0,
      coinDelta: outcome.coinDelta ?? 0,
      freezeAt: outcome.freezeAt ?? null,
      giftHole: outcome.giftHole ?? null,
      jokerType: outcome.jokerType ?? null,
    };
  }

  return null;
}
