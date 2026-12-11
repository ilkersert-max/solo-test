/**
 * Joker System - reusable special abilities
 */

import { Board, type Position } from './board';
import { t } from '../i18n';

/** How a joker is aimed: instantly, at one peg, or peg-then-hole. */
export type JokerTargetKind = 'instant' | 'peg' | 'pegHole';

export function jokerTargetKind(type: JokerType): JokerTargetKind {
  switch (type) {
    case 'rocket':
    case 'bomb':
    case 'sweep':
    case 'combo':
      return 'peg';
    case 'magnet':
    case 'portal':
      return 'pegHole';
    default:
      return 'instant';
  }
}

export type JokerType =
  | 'rocket'
  | 'bomb'
  | 'magnet'
  | 'shield'
  | 'reverse'
  | 'extra-move'
  | 'sweep'
  | 'combo'
  | 'portal';

export interface JokerInit {
  id: string;
  type: JokerType;
  nameKey: string;
  descriptionKey: string;
  icon: string;
  cooldown?: number;
  activated?: boolean;
}

export class Joker {
  id: string;
  type: JokerType;
  nameKey: string;
  descriptionKey: string;
  icon: string;
  cooldown?: number;
  activated: boolean;

  constructor(init: JokerInit) {
    this.id = init.id;
    this.type = init.type;
    this.nameKey = init.nameKey;
    this.descriptionKey = init.descriptionKey;
    this.icon = init.icon;
    this.cooldown = init.cooldown;
    this.activated = init.activated ?? false;
  }

  /** Localized display name (keeps existing `.name` call sites working). */
  get name(): string {
    return t(this.nameKey);
  }

  /** Localized display description (keeps existing `.description` call sites working). */
  get description(): string {
    return t(this.descriptionKey);
  }
}

export interface JokerResult {
  success: boolean;
  message: string;
}

export class JokerDeck {
  private jokers: Joker[];

  constructor(jokers: Joker[]) {
    // Copy into fresh Joker instances so toggling `activated` on a deck never
    // mutates the shared DEFAULT_JOKERS entries (and getters survive the copy).
    this.jokers = jokers.map(
      j =>
        new Joker({
          id: j.id,
          type: j.type,
          nameKey: j.nameKey,
          descriptionKey: j.descriptionKey,
          icon: j.icon,
          cooldown: j.cooldown,
          activated: j.activated,
        })
    );
  }

  getAvailable(): Joker[] {
    return this.jokers.filter(j => !j.activated);
  }

  getAll(): Joker[] {
    return this.jokers;
  }

  getByType(type: JokerType): Joker | undefined {
    return this.jokers.find(j => j.type === type && !j.activated);
  }

  activateJoker(type: JokerType, board: Board): JokerResult {
    return this.activateJokerAt(type, board);
  }

  /**
   * Targeted activation: `target` is the peg the player picked (and `hole`
   * the destination for magnet/portal). Without a target, targeted jokers
   * fall back to their legacy automatic behaviour.
   */
  activateJokerAt(type: JokerType, board: Board, target?: Position, hole?: Position): JokerResult {
    const joker = this.getByType(type);
    if (!joker) return { success: false, message: t('jokerMsg.unavailable') };

    let result: JokerResult;

    switch (type) {
      case 'rocket':
        result = target ? this.applyRocketAt(board, target) : this.applyRocket(board);
        break;
      case 'bomb':
        result = target ? this.applyBombAt(board, target) : this.applyBomb(board);
        break;
      case 'magnet':
        result = target && hole ? this.applyMagnetAt(board, target, hole) : this.applyMagnet(board);
        break;
      case 'shield':
        result = { success: true, message: t('jokerMsg.shieldActive') };
        break;
      case 'reverse':
        result = { success: true, message: t('jokerMsg.reverseActive') };
        break;
      case 'extra-move':
        result = { success: true, message: t('jokerMsg.extraMove') };
        break;
      case 'sweep':
        result = target ? this.applySweepAt(board, target) : this.applySweep(board);
        break;
      case 'combo':
        result = target ? this.applyComboAt(board, target) : this.applyCombo(board);
        break;
      case 'portal':
        result = target && hole ? this.applyPortalAt(board, target, hole) : this.applyPortal(board);
        break;
      default:
        result = { success: false, message: t('jokerMsg.unknown') };
    }

    if (result.success) joker.activated = true;
    return result;
  }

  private pegAt(board: Board, pos: Position) {
    const tile = board.getTileAt(pos.x, pos.y);
    return tile && tile.type === 'peg' ? tile : null;
  }

  private holeAt(board: Board, pos: Position) {
    const tile = board.getTileAt(pos.x, pos.y);
    return tile && tile.type === 'hole' ? tile : null;
  }

  /** Rocket: clear up to 3 pegs in a straight line starting at the tapped peg. */
  private applyRocketAt(board: Board, target: Position): JokerResult {
    const start = this.pegAt(board, target);
    if (!start) return { success: false, message: t('jokerMsg.needPeg') };
    const dirs = [
      { x: 1, y: 0 },
      { x: -1, y: 0 },
      { x: 0, y: 1 },
      { x: 0, y: -1 },
    ];
    let bestLine: typeof start[] = [];
    for (const dir of dirs) {
      const line = [start];
      let x = start.position.x + dir.x;
      let y = start.position.y + dir.y;
      for (;;) {
        const tile = board.getTileAt(x, y);
        if (!tile || tile.type !== 'peg') break;
        line.push(tile);
        x += dir.x;
        y += dir.y;
      }
      if (line.length > bestLine.length) bestLine = line;
    }
    const removeCount = Math.min(3, bestLine.length);
    for (let i = 0; i < removeCount; i++) bestLine[i].type = 'hole';
    return { success: true, message: t('jokerMsg.rocketSuccessCount', { count: removeCount }) };
  }

  /** Bomb: blow up the tapped peg and the nearest pegs to it (up to 3). */
  private applyBombAt(board: Board, target: Position): JokerResult {
    if (!this.pegAt(board, target)) return { success: false, message: t('jokerMsg.needPeg') };
    const pegs = board.tiles
      .filter(t => t.type === 'peg')
      .map((tile, index) => ({ tile, index, dist: Math.abs(tile.position.x - target.x) + Math.abs(tile.position.y - target.y) }))
      .sort((a, b) => a.dist - b.dist || a.index - b.index);
    const removeCount = Math.min(3, pegs.length);
    for (let i = 0; i < removeCount; i++) pegs[i].tile.type = 'hole';
    return { success: true, message: t('jokerMsg.bombSuccess', { count: removeCount }) };
  }

  /** Sweep: remove the tapped peg plus its nearest neighbouring peg. */
  private applySweepAt(board: Board, target: Position): JokerResult {
    const first = this.pegAt(board, target);
    if (!first) return { success: false, message: t('jokerMsg.needPeg') };
    const pegs = board.tiles.filter(t => t.type === 'peg');
    first.type = 'hole';
    let removeCount = 1;
    if (pegs.length > 1) {
      const others = pegs
        .filter(t => t !== first)
        .map((tile, index) => ({ tile, index, dist: Math.abs(tile.position.x - target.x) + Math.abs(tile.position.y - target.y) }))
        .sort((a, b) => a.dist - b.dist || a.index - b.index);
      others[0].tile.type = 'hole';
      removeCount = 2;
    }
    return { success: true, message: t('jokerMsg.sweepSuccess', { count: removeCount }) };
  }

  /** Combo: jump from the tapped peg, then chain a second jump if possible. */
  private applyComboAt(board: Board, target: Position): JokerResult {
    const start = this.pegAt(board, target);
    if (!start) return { success: false, message: t('jokerMsg.needPeg') };
    const first = board.getValidMoves().find(m => m.from === start);
    if (!first) return { success: false, message: t('jokerMsg.comboNoJump') };
    board.makeMove(first);
    let made = 1;
    const second = board.getValidMoves().find(m => m.from === first.to);
    if (second) {
      board.makeMove(second);
      made = 2;
    }
    return { success: true, message: t('jokerMsg.comboSuccess', { count: made }) };
  }

  /** Magnet: pull the tapped peg into the tapped hole (no capture). */
  private applyMagnetAt(board: Board, target: Position, holePos: Position): JokerResult {
    const peg = this.pegAt(board, target);
    if (!peg) return { success: false, message: t('jokerMsg.needPeg') };
    const hole = this.holeAt(board, holePos);
    if (!hole) return { success: false, message: t('jokerMsg.needHole') };
    if (!board.forceMove(peg, hole)) return { success: false, message: t('jokerMsg.magnetFail') };
    return { success: true, message: t('jokerMsg.magnetSuccess') };
  }

  /** Portal: teleport the tapped peg to the tapped hole if the board stays playable. */
  private applyPortalAt(board: Board, target: Position, holePos: Position): JokerResult {
    const peg = this.pegAt(board, target);
    if (!peg) return { success: false, message: t('jokerMsg.needPeg') };
    const hole = this.holeAt(board, holePos);
    if (!hole) return { success: false, message: t('jokerMsg.needHole') };
    if (board.getRemainingPegs() <= 1) return { success: false, message: t('jokerMsg.portalNoWhere') };
    peg.type = 'hole';
    hole.type = 'peg';
    if (board.getRemainingPegs() > 1 && board.getValidMoves().length > 0) {
      // Record the teleport in undo history like a move would.
      board.moveHistory = board.moveHistory.slice(0, board.moveIndex + 1);
      board.moveHistory.push(board.capture());
      board.moveIndex = board.moveHistory.length - 1;
      return { success: true, message: t('jokerMsg.portalSuccess') };
    }
    hole.type = 'hole';
    peg.type = 'peg';
    return { success: false, message: t('jokerMsg.portalUnsafe') };
  }

  private applyRocket(board: Board): JokerResult {
    const moves = board.getValidMoves();
    if (moves.length === 0) return { success: false, message: t('jokerMsg.noMoves') };
    board.makeMove(moves[0]);
    return { success: true, message: t('jokerMsg.rocketSuccess') };
  }

  private applyBomb(board: Board): JokerResult {
    const pegs = board.tiles.filter(t => t.type === 'peg');
    if (pegs.length === 0) return { success: false, message: t('jokerMsg.noPegs') };
    const removeCount = Math.min(3, pegs.length);
    for (let i = 0; i < removeCount; i++) pegs[i].type = 'hole';
    return { success: true, message: t('jokerMsg.bombSuccess', { count: removeCount }) };
  }

  private applyMagnet(board: Board): JokerResult {
    const peg = board.tiles.find(t => t.type === 'peg');
    const hole = board.tiles.find(t => t.type === 'hole');
    if (!peg || !hole) return { success: false, message: t('jokerMsg.magnetFail') };
    peg.type = 'hole';
    hole.type = 'peg';
    return { success: true, message: t('jokerMsg.magnetSuccess') };
  }

  private applySweep(board: Board): JokerResult {
    const pegs = board.tiles.filter(t => t.type === 'peg');
    if (pegs.length === 0) return { success: false, message: t('jokerMsg.noPegs') };
    const removeCount = Math.min(2, Math.max(0, pegs.length - 1));
    for (let i = 0; i < removeCount; i++) {
      pegs[pegs.length - 1 - i].type = 'hole';
    }
    return { success: true, message: t('jokerMsg.sweepSuccess', { count: removeCount }) };
  }

  private applyCombo(board: Board): JokerResult {
    let made = 0;
    for (let i = 0; i < 2; i++) {
      const moves = board.getValidMoves();
      if (moves.length === 0) break;
      board.makeMove(moves[i % moves.length]);
      made++;
    }
    if (made === 0) return { success: false, message: t('jokerMsg.noMoves') };
    return { success: true, message: t('jokerMsg.comboSuccess', { count: made }) };
  }

  private applyPortal(board: Board): JokerResult {
    const pegs = board.tiles.filter(t => t.type === 'peg');
    const holes = board.tiles.filter(t => t.type === 'hole');
    if (pegs.length <= 1 || holes.length === 0) {
      return { success: false, message: t('jokerMsg.portalNoWhere') };
    }
    for (let attempt = 0; attempt < 12; attempt++) {
      const peg = pegs[Math.floor(Math.random() * pegs.length)];
      const hole = holes[Math.floor(Math.random() * holes.length)];
      const from = peg.type;
      peg.type = 'hole';
      hole.type = 'peg';
      if (board.getRemainingPegs() > 1 && board.getValidMoves().length > 0) {
        return { success: true, message: t('jokerMsg.portalSuccess') };
      }
      hole.type = 'hole';
      peg.type = from;
    }
    return { success: false, message: t('jokerMsg.portalFail') };
  }

  /** Make a joker usable or spent for the current level. */
  setAvailable(type: JokerType, available: boolean): void {
    const joker = this.jokers.find(j => j.type === type);
    if (joker) joker.activated = !available;
  }

  /** Disable one available joker (used by a chaos event). */
  disableOne(): Joker | null {
    const candidates = this.jokers.filter(j => !j.activated);
    if (candidates.length === 0) return null;
    const joker = candidates[Math.floor(Math.random() * candidates.length)];
    joker.activated = true;
    return joker;
  }

  /** Restore one joker without consuming inventory (used by ad reward). */
  rewardOne(): Joker | null {
    const joker = this.jokers.find(j => j.activated) || this.jokers[0];
    if (!joker) return null;
    joker.activated = false;
    return joker;
  }

  resetLevel(): void {
    this.jokers.forEach(j => (j.activated = false));
  }
}

export const DEFAULT_JOKERS: Joker[] = [
  new Joker({ id: 'rocket-1', type: 'rocket', nameKey: 'joker.rocket.name', descriptionKey: 'joker.rocket.description', icon: '🚀', cooldown: 3, activated: false }),
  new Joker({ id: 'bomb-1', type: 'bomb', nameKey: 'joker.bomb.name', descriptionKey: 'joker.bomb.description', icon: '💣', cooldown: 5, activated: false }),
  new Joker({ id: 'magnet-1', type: 'magnet', nameKey: 'joker.magnet.name', descriptionKey: 'joker.magnet.description', icon: '🧲', cooldown: 4, activated: false }),
  new Joker({ id: 'shield-1', type: 'shield', nameKey: 'joker.shield.name', descriptionKey: 'joker.shield.description', icon: '🛡️', cooldown: 2, activated: false }),
  new Joker({ id: 'reverse-1', type: 'reverse', nameKey: 'joker.reverse.name', descriptionKey: 'joker.reverse.description', icon: '🔄', cooldown: 3, activated: false }),
  new Joker({ id: 'extra-1', type: 'extra-move', nameKey: 'joker.extra-move.name', descriptionKey: 'joker.extra-move.description', icon: '✨', cooldown: 4, activated: false }),
  new Joker({ id: 'sweep-1', type: 'sweep', nameKey: 'joker.sweep.name', descriptionKey: 'joker.sweep.description', icon: '🧹', cooldown: 4, activated: false }),
  new Joker({ id: 'combo-1', type: 'combo', nameKey: 'joker.combo.name', descriptionKey: 'joker.combo.description', icon: '🦘', cooldown: 5, activated: false }),
  new Joker({ id: 'portal-1', type: 'portal', nameKey: 'joker.portal.name', descriptionKey: 'joker.portal.description', icon: '🌀', cooldown: 3, activated: false }),
];
