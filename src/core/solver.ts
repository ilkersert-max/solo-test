/**
 * Peg-solitaire solver: bitboard DFS with dead-state memoization.
 *
 * The old BFS over serialized boards exploded combinatorially on a 30-peg
 * board. This solver encodes the position as a BigInt bitmask over the
 * board's cells and depth-first searches for a path down to a target peg
 * count, remembering every exhausted state (`dead`) so subtrees are never
 * re-explored. Move ordering (landing centrality + neighbourhood density)
 * finds classic-board solutions quickly; a node budget bounds the work so
 * QA audits stay responsive — `budget` means "unknown", never "unsolvable".
 *
 * It deliberately knows nothing about jokers or chaos: it answers the pure
 * board question the level audit needs (can this layout reach the target?).
 */

import { Board, type Move, type Position } from './board';

export interface SolverMove {
  from: Position;
  jumpOver: Position;
  to: Position;
}

export type SolverStatus = 'solved' | 'unsolvable' | 'budget';

export interface SolveResult {
  status: SolverStatus;
  targetPegs: number;
  /** Moves to reach the target (null unless solved). */
  moves: SolverMove[] | null;
  /** Lowest peg count seen anywhere in the explored tree. */
  minPegsSeen: number;
  nodes: number;
}

interface ProblemMove {
  from: number;
  jump: number;
  to: number;
  clearMask: bigint;
  setBit: bigint;
  /** Static ordering bonus: centrality of the landing cell. */
  centreScore: number;
}

interface Problem {
  cells: Position[];
  bits: bigint[];
  moves: ProblemMove[];
  neighbours: number[][];
  startMask: bigint;
  startPegs: number;
}

class BudgetExceeded extends Error {}

function buildProblem(board: Board): Problem {
  const cells = board.tiles.map(t => ({ ...t.position }));
  const indexByKey = new Map<string, number>();
  cells.forEach((cell, i) => indexByKey.set(`${cell.x}:${cell.y}`, i));
  const bits = cells.map((_, i) => 1n << BigInt(i));

  const cx = (Math.min(...cells.map(c => c.x)) + Math.max(...cells.map(c => c.x))) / 2;
  const cy = (Math.min(...cells.map(c => c.y)) + Math.max(...cells.map(c => c.y))) / 2;

  const neighbours: number[][] = cells.map(() => []);
  const moves: ProblemMove[] = [];
  const directions = [
    { x: 0, y: -1 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
    { x: -1, y: 0 },
  ];
  cells.forEach((cell, i) => {
    for (const dir of directions) {
      const jumpIdx = indexByKey.get(`${cell.x + dir.x}:${cell.y + dir.y}`);
      const landIdx = indexByKey.get(`${cell.x + 2 * dir.x}:${cell.y + 2 * dir.y}`);
      if (jumpIdx !== undefined) neighbours[i].push(jumpIdx);
      if (jumpIdx === undefined || landIdx === undefined) continue;
      moves.push({
        from: i,
        jump: jumpIdx,
        to: landIdx,
        clearMask: bits[i] | bits[jumpIdx],
        setBit: bits[landIdx],
        centreScore: -Math.hypot(cells[landIdx].x - cx, cells[landIdx].y - cy),
      });
    }
  });

  let startMask = 0n;
  let startPegs = 0;
  board.tiles.forEach((tile, i) => {
    if (tile.type === 'peg') {
      startMask |= bits[i];
      startPegs++;
    }
  });

  return { cells, bits, moves, neighbours, startMask, startPegs };
}

function pegNeighbourCount(problem: Problem, mask: bigint, cell: number): number {
  let count = 0;
  for (const n of problem.neighbours[cell]) {
    if ((mask & problem.bits[n]) !== 0n) count++;
  }
  return count;
}

/**
 * Search for a sequence of jumps reducing the board to `targetPegs` pegs.
 * `maxNodes` bounds the work; exhausting it yields status `budget`.
 */
export function solveToTarget(board: Board, targetPegs: number, maxNodes = 400_000): SolveResult {
  const problem = buildProblem(board);
  const budget = Math.max(1, Math.floor(maxNodes));
  const dead = new Set<bigint>();
  const path: SolverMove[] = [];
  let nodes = 0;
  let minPegsSeen = problem.startPegs;

  const dfs = (mask: bigint, pegs: number): boolean => {
    nodes++;
    if (nodes > budget) throw new BudgetExceeded();
    if (pegs < minPegsSeen) minPegsSeen = pegs;
    if (pegs <= targetPegs) return true;
    if (dead.has(mask)) return false;

    const candidates: ProblemMove[] = [];
    for (const move of problem.moves) {
      if (
        (mask & problem.bits[move.from]) !== 0n &&
        (mask & problem.bits[move.jump]) !== 0n &&
        (mask & move.setBit) === 0n
      ) {
        candidates.push(move);
      }
    }
    if (candidates.length === 0) {
      dead.add(mask);
      return false;
    }

    candidates.sort((a, b) => {
      const score = (m: ProblemMove) => {
        let value =
          m.centreScore * 2 +
          pegNeighbourCount(problem, mask, m.jump) * 3 +
          pegNeighbourCount(problem, mask, m.to) * 2 -
          pegNeighbourCount(problem, mask, m.from);
        // Endgame: mobility of the resulting position decides everything.
        if (pegs <= 9) {
          const next = (mask & ~m.clearMask) | m.setBit;
          let mobility = 0;
          for (const other of problem.moves) {
            if (
              (next & problem.bits[other.from]) !== 0n &&
              (next & problem.bits[other.jump]) !== 0n &&
              (next & other.setBit) === 0n
            ) {
              mobility++;
            }
          }
          value += mobility * 6;
        }
        return value;
      };
      return score(b) - score(a);
    });

    for (const move of candidates) {
      const next = (mask & ~move.clearMask) | move.setBit;
      path.push({
        from: problem.cells[move.from],
        jumpOver: problem.cells[move.jump],
        to: problem.cells[move.to],
      });
      if (dfs(next, pegs - 1)) return true;
      path.pop();
    }

    dead.add(mask);
    return false;
  };

  try {
    const solved = dfs(problem.startMask, problem.startPegs);
    return {
      status: solved ? 'solved' : 'unsolvable',
      targetPegs,
      moves: solved ? [...path] : null,
      minPegsSeen,
      nodes,
    };
  } catch (error) {
    if (error instanceof BudgetExceeded) {
      return { status: 'budget', targetPegs, moves: null, minPegsSeen, nodes };
    }
    throw error;
  }
}

/** Replay a solver solution on a fresh copy of the board (verification). */
export function verifySolution(board: Board, moves: SolverMove[]): boolean {
  const sim = board.clone();
  for (const move of moves) {
    const from = sim.getTileAt(move.from.x, move.from.y);
    const jump = sim.getTileAt(move.jumpOver.x, move.jumpOver.y);
    const to = sim.getTileAt(move.to.x, move.to.y);
    if (!from || !jump || !to) return false;
    if (!sim.makeMove({ from, jumpOver: jump, to })) return false;
  }
  return true;
}

/**
 * Legacy entry point: find a full solution to one peg, returned as board
 * `Move`s (tile references on a clone). Returns null when unsolvable or
 * when the node budget runs out.
 */
export function solveBoard(board: Board, maxDepth = 50): Move[] | null {
  void maxDepth;
  const result = solveToTarget(board, 1, 600_000);
  if (!result.moves) return null;
  const sim = board.clone();
  const moves: Move[] = [];
  for (const step of result.moves) {
    const from = sim.getTileAt(step.from.x, step.from.y);
    const jumpOver = sim.getTileAt(step.jumpOver.x, step.jumpOver.y);
    const to = sim.getTileAt(step.to.x, step.to.y);
    if (!from || !jumpOver || !to || !sim.makeMove({ from, jumpOver, to })) return null;
    moves.push({ from, jumpOver, to });
  }
  return moves;
}

export function canMakeMove(board: Board): boolean {
  return board.getValidMoves().length > 0;
}

export function analyzeBoard(board: Board): {
  solvable: boolean;
  minMoves: number | null;
  avgBranchingFactor: number;
} {
  const solution = solveBoard(board, 30);
  const moves = board.getValidMoves();
  return {
    solvable: solution !== null,
    minMoves: solution ? solution.length : null,
    avgBranchingFactor: moves.length,
  };
}
