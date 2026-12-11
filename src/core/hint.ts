/**
 * Move suggestion ("Öneri") — rule-based v1, deliberately not a solver.
 *
 * Every legal jump is scored by simulating the resulting board: mobility it
 * leaves behind, how connected the surviving pegs stay, isolated pegs,
 * edge/corner pegs and distance to the centre. A move that leaves a dead
 * board (or finishes the game) is scored decisively. The full solution
 * search belongs to the fairness/solver workstream; until then the game
 * labels this honestly as a suggestion, never as "the solution".
 */

import type { Board } from './board';
import { t } from '../i18n';

export interface SuggestedMove {
  from: { x: number; y: number };
  to: { x: number; y: number };
  score: number;
  reason: string;
}

export interface PositionLike {
  x: number;
  y: number;
}

export const FREE_HINTS_PER_DAY = 3;
export const HINT_COIN_COST = 10;

const STORAGE_KEY = 'solo-test-hint-v1';

interface HintData {
  date: string;
  usedFree: number;
}

function safeStorage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

function todayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export class HintStore {
  private data: HintData;
  private storage: Storage | null;

  constructor(storage: Storage | null = safeStorage()) {
    this.storage = storage;
    this.data = this.load();
  }

  private load(): HintData {
    const fallback: HintData = { date: todayKey(), usedFree: 0 };
    if (!this.storage) return fallback;
    try {
      const raw = this.storage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw) as Partial<HintData>;
      const used = Math.floor(Number(parsed.usedFree) || 0);
      return {
        date: typeof parsed.date === 'string' ? parsed.date : todayKey(),
        usedFree: Number.isFinite(used) && used > 0 ? used : 0,
      };
    } catch {
      return fallback;
    }
  }

  private save(): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // In-memory quota still applies for the session.
    }
  }

  private rollDay(): void {
    const today = todayKey();
    if (this.data.date !== today) {
      this.data = { date: today, usedFree: 0 };
      this.save();
    }
  }

  freeRemaining(): number {
    this.rollDay();
    return Math.max(0, FREE_HINTS_PER_DAY - this.data.usedFree);
  }

  /** Consume one free suggestion if any remain. */
  useFree(): boolean {
    this.rollDay();
    if (this.data.usedFree >= FREE_HINTS_PER_DAY) return false;
    this.data.usedFree++;
    this.save();
    return true;
  }

  snapshot(): HintData {
    this.rollDay();
    return { ...this.data, usedFree: this.data.usedFree };
  }
}

interface BoardFeatures {
  pegs: number;
  mobility: number;
  adjacentPairs: number;
  isolated: number;
  edgePegs: number;
  cornerPegs: number;
}

function boardFeatures(board: Board): BoardFeatures {
  const pegAt = (x: number, y: number): boolean => board.getTileAt(x, y)?.type === 'peg';
  let pegs = 0;
  let adjacentPairs = 0;
  let isolated = 0;
  let edgePegs = 0;
  let cornerPegs = 0;
  for (const tile of board.tiles) {
    if (tile.type !== 'peg') continue;
    pegs++;
    const { x, y } = tile.position;
    const neighbours = [
      pegAt(x + 1, y) ? 1 : 0,
      pegAt(x - 1, y) ? 1 : 0,
      pegAt(x, y + 1) ? 1 : 0,
      pegAt(x, y - 1) ? 1 : 0,
    ];
    // Count each pair once (right + down neighbours only).
    if (pegAt(x + 1, y)) adjacentPairs++;
    if (pegAt(x, y + 1)) adjacentPairs++;
    if (neighbours.every(n => n === 0)) isolated++;
    const onEdge = x === 0 || y === 0 || x === board.width - 1 || y === board.height - 1;
    if (onEdge) edgePegs++;
    if ((x === 0 || x === board.width - 1) && (y === 0 || y === board.height - 1)) cornerPegs++;
  }
  return { pegs, mobility: board.getValidMoves().length, adjacentPairs, isolated, edgePegs, cornerPegs };
}

function centreDistance(board: Board, pos: PositionLike): number {
  const cx = (board.width - 1) / 2;
  const cy = (board.height - 1) / 2;
  return Math.hypot(pos.x - cx, pos.y - cy);
}

/** Pick the best-scoring legal jump, or null when no move exists. */
export function suggestMove(board: Board, freezeAt?: PositionLike | null): SuggestedMove | null {
  const moves = board.getValidMoves().filter(
    move => !(freezeAt && move.from.position.x === freezeAt.x && move.from.position.y === freezeAt.y)
  );
  if (moves.length === 0) return null;

  let best: SuggestedMove | null = null;
  for (const move of moves) {
    const sim = board.clone();
    const from = sim.getTileAt(move.from.position.x, move.from.position.y);
    const jump = sim.getTileAt(move.jumpOver.position.x, move.jumpOver.position.y);
    const to = sim.getTileAt(move.to.position.x, move.to.position.y);
    if (!from || !jump || !to || !sim.makeMove({ from, jumpOver: jump, to })) continue;

    const features = boardFeatures(sim);
    let score = 0;
    if (features.pegs <= 1) {
      score += 1000; // finishing move
    } else if (features.mobility === 0) {
      score -= 1000; // dead board with pegs left: never pick unless forced
    }
    score += Math.min(features.mobility, 10) * 12;
    score += features.adjacentPairs * 4;
    score -= features.isolated * 18;
    score -= features.edgePegs * 3;
    score -= features.cornerPegs * 8;
    score -= centreDistance(sim, move.to.position) * 2;
    if (features.pegs === 2) score += 120;

    let reason = t('hint.reason.open');
    if (features.pegs <= 1) {
      reason = t('hint.reason.finish');
    } else if (features.mobility >= 4) {
      reason = t('hint.reason.mobility');
    } else if (features.isolated === 0 && features.adjacentPairs >= 4) {
      reason = t('hint.reason.connected');
    } else if (features.mobility === 0) {
      reason = t('hint.reason.forced');
    }

    if (!best || score > best.score) {
      best = {
        from: { ...move.from.position },
        to: { ...move.to.position },
        score,
        reason,
      };
    }
  }
  return best;
}
