/**
 * Level fairness audit: bounded solver proof + human-like playouts.
 *
 * Three independent signals per chapter:
 *  1. `solverToPass` — exhaustive DFS (bitboard, dead-state memo) proving
 *     whether the pass target is reachable at all, and whether one peg is.
 *     Status `budget` means "unknown within the node budget", never a proof.
 *  2. Random playouts (legacy signal, kept for continuity).
 *  3. Human-like policies: `greedy` picks the move the in-game Öneri would
 *     suggest (mobility/connectivity scoring), `cautious` additionally
 *     refuses moves that strand the board while alternatives exist. Both
 *     use epsilon-random tie exploration so trials vary.
 *
 * A chapter is `impossible` only when the solver exhausts the tree;
 * `unknown` when the budget ran out and no policy ever passes; otherwise
 * the greedy/cautious pass rates grade it ok/tight/risky. Chaos and jokers
 * are excluded (pure board), so the verdict is conservative for later
 * seasons.
 */

import { Board, type Move, type Position } from './board';
import { createBoardForLevel, getLevelConfig, TOTAL_CHAPTERS } from '../content/levels';
import { makeRng, type Rng } from './rng';
import { solveToTarget, type SolverStatus } from './solver';

export type PolicyName = 'random' | 'greedy' | 'cautious';
export type AuditVerdict = 'ok' | 'tight' | 'risky' | 'impossible' | 'unknown';

export interface PolicyAudit {
  passRate: number;
  onePegRate: number;
  medianFinalPegs: number;
  minFinalPegs: number;
  averageMoves: number;
}

export interface SolverAudit {
  status: SolverStatus;
  nodes: number;
  minPegsSeen: number;
}

export interface ChapterAudit {
  chapter: number;
  trials: number;
  startingPegs: number;
  passLimit: number;
  /** Legacy random-policy aggregates (kept for existing consumers). */
  passRate: number;
  onePegRate: number;
  medianFinalPegs: number;
  minFinalPegs: number;
  averageMoves: number;
  policies: Record<PolicyName, PolicyAudit>;
  solverToPass: SolverAudit;
  solverToOne: SolverAudit;
  verdict: AuditVerdict;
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
    const neighbours = [pegAt(x + 1, y), pegAt(x - 1, y), pegAt(x, y + 1), pegAt(x, y - 1)];
    if (neighbours[0]) adjacentPairs++;
    if (neighbours[2]) adjacentPairs++;
    if (neighbours.every(n => !n)) isolated++;
    const onEdge = x === 0 || y === 0 || x === board.width - 1 || y === board.height - 1;
    if (onEdge) edgePegs++;
    if ((x === 0 || x === board.width - 1) && (y === 0 || y === board.height - 1)) cornerPegs++;
  }
  return { pegs, mobility: board.getValidMoves().length, adjacentPairs, isolated, edgePegs, cornerPegs };
}

function centreDistance(board: Board, pos: Position): number {
  const cx = (board.width - 1) / 2;
  const cy = (board.height - 1) / 2;
  return Math.hypot(pos.x - cx, pos.y - cy);
}

/** Mirrors the Öneri scoring in core/hint.ts (kept local for QA tuning). */
function scoreMove(board: Board, move: Move): number {
  const sim = board.clone();
  const from = sim.getTileAt(move.from.position.x, move.from.position.y);
  const jump = sim.getTileAt(move.jumpOver.position.x, move.jumpOver.position.y);
  const to = sim.getTileAt(move.to.position.x, move.to.position.y);
  if (!from || !jump || !to || !sim.makeMove({ from, jumpOver: jump, to })) return -Infinity;
  const f = boardFeatures(sim);
  let score = 0;
  if (f.pegs <= 1) score += 1000;
  else if (f.mobility === 0) score -= 1000;
  score += Math.min(f.mobility, 10) * 12;
  score += f.adjacentPairs * 4;
  score -= f.isolated * 18;
  score -= f.edgePegs * 3;
  score -= f.cornerPegs * 8;
  score -= centreDistance(sim, move.to.position) * 2;
  if (f.pegs === 2) score += 120;
  return score;
}

function pickMove(board: Board, policy: PolicyName, rng: Rng): Move | null {
  const valid = board.getValidMoves();
  if (valid.length === 0) return null;
  if (policy === 'random') return valid[Math.floor(rng() * valid.length)];

  const epsilon = policy === 'greedy' ? 0.15 : 0.1;
  if (rng() < epsilon) return valid[Math.floor(rng() * valid.length)];

  let bestMove: Move | null = null;
  let bestScore = -Infinity;
  for (const move of valid) {
    const score = scoreMove(board, move);
    if (policy === 'cautious' && score <= -1000) continue; // stranded board, skip if possible
    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }
  }
  // Cautious policy with every move stranding: fall back to plain greedy.
  return bestMove ?? valid[Math.floor(rng() * valid.length)];
}

function simulatePolicy(
  initialState: string,
  width: number,
  height: number,
  passLimit: number,
  trials: number,
  policy: PolicyName,
  rng: Rng
): PolicyAudit {
  const finals: number[] = [];
  let totalMoves = 0;
  let passes = 0;
  let onePeg = 0;

  for (let trial = 0; trial < trials; trial++) {
    const board = Board.fromSerialized(initialState, width, height);
    let moves = 0;
    for (;;) {
      const move = pickMove(board, policy, rng);
      if (!move) break;
      board.makeMove(move);
      moves++;
    }
    totalMoves += moves;
    const remaining = board.getRemainingPegs();
    finals.push(remaining);
    if (remaining <= passLimit) passes++;
    if (remaining <= 1) onePeg++;
  }

  finals.sort((a, b) => a - b);
  return {
    passRate: trials > 0 ? passes / trials : 0,
    onePegRate: trials > 0 ? onePeg / trials : 0,
    medianFinalPegs: finals.length > 0 ? finals[Math.floor(finals.length / 2)] : 0,
    minFinalPegs: finals.length > 0 ? finals[0] : 0,
    averageMoves: trials > 0 ? totalMoves / trials : 0,
  };
}

function verdictFor(
  solverToPass: SolverAudit,
  greedy: PolicyAudit,
  cautious: PolicyAudit
): AuditVerdict {
  if (solverToPass.status === 'unsolvable') return 'impossible';
  if (solverToPass.status === 'budget' && greedy.passRate === 0 && cautious.passRate === 0) {
    return 'unknown';
  }
  if (greedy.passRate >= 0.6) return 'ok';
  if (cautious.passRate >= 0.35 || greedy.passRate >= 0.3) return 'tight';
  return 'risky';
}

function auditOne(
  chapter: number,
  trials: number,
  rngSeed: number,
  solverNodes: number
): ChapterAudit {
  const initial = createBoardForLevel(chapter);
  const config = getLevelConfig(chapter);
  const initialState = initial.serialize();
  const rng = makeRng(rngSeed ^ (chapter * 7919));

  const policies: Record<PolicyName, PolicyAudit> = {
    random: simulatePolicy(initialState, initial.width, initial.height, config.passLimit, trials, 'random', rng),
    greedy: simulatePolicy(initialState, initial.width, initial.height, config.passLimit, trials, 'greedy', rng),
    cautious: simulatePolicy(initialState, initial.width, initial.height, config.passLimit, trials, 'cautious', rng),
  };

  const passResult = solveToTarget(initial, config.passLimit, solverNodes);
  const oneResult = solveToTarget(initial, 1, solverNodes);
  const solverToPass: SolverAudit = {
    status: passResult.status,
    nodes: passResult.nodes,
    minPegsSeen: passResult.minPegsSeen,
  };
  const solverToOne: SolverAudit = {
    status: oneResult.status,
    nodes: oneResult.nodes,
    minPegsSeen: oneResult.minPegsSeen,
  };

  return {
    chapter,
    trials,
    startingPegs: initial.getRemainingPegs(),
    passLimit: config.passLimit,
    passRate: policies.random.passRate,
    onePegRate: policies.random.onePegRate,
    medianFinalPegs: policies.random.medianFinalPegs,
    minFinalPegs: policies.random.minFinalPegs,
    averageMoves: policies.random.averageMoves,
    policies,
    solverToPass,
    solverToOne,
    verdict: verdictFor(solverToPass, policies.greedy, policies.cautious),
  };
}

/** Audit one chapter (QA/debug tooling). Trials apply per policy. */
export function auditChapter(
  chapter: number,
  trials = 40,
  seed = 20261207,
  solverNodes = 250_000
): ChapterAudit {
  return auditOne(chapter, Math.max(1, Math.floor(trials)), seed, Math.max(10_000, Math.floor(solverNodes)));
}

/** Audit all 84 chapters. Keep trials/nodes modest — solver calls dominate. */
export function auditAllChapters(
  trials = 12,
  seed = 20261207,
  solverNodes = 150_000
): ChapterAudit[] {
  const results: ChapterAudit[] = [];
  const safeTrials = Math.max(1, Math.floor(trials));
  const safeNodes = Math.max(10_000, Math.floor(solverNodes));
  for (let chapter = 1; chapter <= TOTAL_CHAPTERS; chapter++) {
    results.push(auditOne(chapter, safeTrials, seed, safeNodes));
  }
  return results;
}
