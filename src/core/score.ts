/**
 * Run scoring.
 *
 * Score is deliberately separate from stars: stars say whether the level was
 * passed cleanly, while score rewards *how* it was played (captures made by
 * the player, combo streaks, surviving chaos, finishing fast, avoiding
 * jokers/undos). The same breakdown is shown live in the HUD, persisted as
 * the best score per chapter/day, and ranked in the leaderboard.
 */

import { formatNumber } from '../i18n';

export interface ScoreInput {
  /** Pegs removed by the player's own jumps (joker/chaos removals excluded). */
  captures: number;
  /** Accumulated combo bonus from consecutive captures. */
  comboBonus: number;
  chaosSurvived: number;
  chaosBlocked: number;
  chaosReversed: number;
  undoCount: number;
  jokersUsed: number;
  remainingPegs: number;
  passLimit: number;
  timeLeft: number | null;
  passed: boolean;
}

export interface ScoreBreakdown {
  captures: number;
  capturePoints: number;
  comboBonus: number;
  remainingBonus: number;
  timeBonus: number;
  clearBonus: number;
  noJokerBonus: number;
  chaosBonus: number;
  undoPenalty: number;
  jokerPenalty: number;
  total: number;
}

export const SCORE_POINTS = {
  capture: 100,
  chaosSurvived: 50,
  chaosBlocked: 150,
  chaosReversed: 250,
  undoPenalty: 75,
  jokerPenalty: 50,
  remainingOne: 1000,
  remainingTwo: 500,
  remainingPass: 250,
  clearBonus: 750,
  passBonus: 300,
  noJokerBonus: 400,
  timePerSecond: 15,
  timeBonusCap: 1500,
} as const;

/** Bonus awarded for the capture that extends a streak to `streak`. */
export function comboBonusForStreak(streak: number): number {
  if (streak < 3) return 0;
  return Math.min(60, (streak - 2) * 10);
}

export function computeScore(input: ScoreInput): ScoreBreakdown {
  const captures = Math.max(0, Math.floor(input.captures));
  const capturePoints = captures * SCORE_POINTS.capture;
  const comboBonus = Math.max(0, Math.floor(input.comboBonus));

  let remainingBonus = 0;
  let clearBonus = 0;
  let timeBonus = 0;
  let noJokerBonus = 0;
  if (input.passed) {
    if (input.remainingPegs <= 1) remainingBonus = SCORE_POINTS.remainingOne;
    else if (input.remainingPegs === 2) remainingBonus = SCORE_POINTS.remainingTwo;
    else if (input.remainingPegs <= input.passLimit) remainingBonus = SCORE_POINTS.remainingPass;

    clearBonus = input.remainingPegs <= 1 ? SCORE_POINTS.clearBonus : SCORE_POINTS.passBonus;
    if (input.timeLeft !== null) {
      timeBonus = Math.min(
        SCORE_POINTS.timeBonusCap,
        Math.max(0, Math.ceil(input.timeLeft)) * SCORE_POINTS.timePerSecond
      );
    }
    if (input.jokersUsed === 0) noJokerBonus = SCORE_POINTS.noJokerBonus;
  }

  const chaosBonus =
    Math.max(0, Math.floor(input.chaosSurvived)) * SCORE_POINTS.chaosSurvived +
    Math.max(0, Math.floor(input.chaosBlocked)) * SCORE_POINTS.chaosBlocked +
    Math.max(0, Math.floor(input.chaosReversed)) * SCORE_POINTS.chaosReversed;
  const undoPenalty = Math.max(0, Math.floor(input.undoCount)) * SCORE_POINTS.undoPenalty;
  const jokerPenalty = Math.max(0, Math.floor(input.jokersUsed)) * SCORE_POINTS.jokerPenalty;

  const total = Math.max(
    0,
    capturePoints +
      comboBonus +
      remainingBonus +
      timeBonus +
      clearBonus +
      noJokerBonus +
      chaosBonus -
      undoPenalty -
      jokerPenalty
  );

  return {
    captures,
    capturePoints,
    comboBonus,
    remainingBonus,
    timeBonus,
    clearBonus,
    noJokerBonus,
    chaosBonus,
    undoPenalty,
    jokerPenalty,
    total,
  };
}

/** XP is only paid for beating your own best score, so replays cannot farm it. */
export function xpAwardForScore(scoreDelta: number, stars: number): number {
  if (!Number.isFinite(scoreDelta) || scoreDelta <= 0) return 0;
  const safeStars = Math.max(0, Math.min(3, Math.floor(stars)));
  return 10 + Math.floor(scoreDelta / 10) + safeStars * 5;
}

export function formatPoints(value: number): string {
  return formatNumber(Math.max(0, Math.floor(Number(value) || 0)));
}
