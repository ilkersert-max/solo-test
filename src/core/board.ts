/**
 * Core Board Module - Deterministic peg solitaire board
 */

export type TileType = 'peg' | 'hole';

export interface Position {
  x: number;
  y: number;
}

export interface TileSnapshot {
  type: TileType;
  position: Position;
  isSelected: boolean;
  isRemovable: boolean;
}

export interface Move {
  from: Tile;
  jumpOver: Tile;
  to: Tile;
}

// Traditional peg solitaire jumps are orthogonal only.
const DIRECTIONS: Position[] = [
  { x: 0, y: -1 },
  { x: 1, y: 0 },
  { x: 0, y: 1 },
  { x: -1, y: 0 },
];

export class Tile {
  public type: TileType;
  public position: Position;
  public isSelected = false;
  public isRemovable = false;

  constructor(type: TileType, x: number, y: number) {
    this.type = type;
    this.position = { x, y };
  }

  public snapshot(): TileSnapshot {
    return {
      type: this.type,
      position: { x: this.position.x, y: this.position.y },
      isSelected: this.isSelected,
      isRemovable: this.isRemovable,
    };
  }

  public restore(snap: TileSnapshot): void {
    this.type = snap.type;
    this.position = { x: snap.position.x, y: snap.position.y };
    this.isSelected = snap.isSelected;
    this.isRemovable = snap.isRemovable;
  }
}

export class Board {
  public tiles: Tile[];
  public width: number;
  public height: number;
  public spacing = 64;
  public selectedTile: Tile | null = null;
  public moveHistory: TileSnapshot[][] = [];
  public moveIndex = 0;
  private tileIndex = new Map<string, Tile>();

  constructor(width: number, height: number, tileTypes: Array<{ type: TileType; count: number }>) {
    this.width = width;
    this.height = height;
    this.tiles = [];

    const pegEntry = tileTypes.find(t => t.type === 'peg');
    const pegCount = Math.min(pegEntry ? pegEntry.count : 0, width * height);

    let index = 0;
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const type: TileType = index < pegCount ? 'peg' : 'hole';
        this.tiles.push(new Tile(type, x, y));
        index++;
      }
    }

    const firstPeg = this.tiles.find(t => t.type === 'peg');
    if (firstPeg) this.selectedTile = firstPeg;

    this.rebuildTileIndex();
    this.moveHistory = [this.snapshotTiles()];
    this.moveIndex = 0;
  }

  private snapshotTiles(): TileSnapshot[] {
    return this.tiles.map(t => t.snapshot());
  }

  private restoreSnapshot(snap: TileSnapshot[]): void {
    this.tiles.forEach((tile, i) => {
      if (snap[i]) tile.restore(snap[i]);
    });
    this.selectedTile = this.tiles.find(t => t.type === 'peg') || null;
  }

  /** Public snapshot handle for transient effects that need rollback. */
  public capture(): TileSnapshot[] {
    return this.snapshotTiles();
  }

  /** Restore a snapshot captured with capture(). */
  public restore(snap: TileSnapshot[]): void {
    this.restoreSnapshot(snap);
  }

  /** Reset the undo/redo history after the initial layout was prepared. */
  public rebaseHistory(): void {
    this.moveHistory = [this.snapshotTiles()];
    this.moveIndex = 0;
  }

  /** Record the current state in undo history (after direct tile mutations). */
  public pushHistory(): void {
    this.moveHistory = this.moveHistory.slice(0, this.moveIndex + 1);
    this.moveHistory.push(this.snapshotTiles());
    this.moveIndex = this.moveHistory.length - 1;
  }

  /** Rebuild the position index (call after replacing board.tiles wholesale). */
  public rebuildTileIndex(): void {
    this.tileIndex.clear();
    for (const tile of this.tiles) {
      this.tileIndex.set(`${tile.position.x}:${tile.position.y}`, tile);
    }
  }

  /** Build a board from a serialized string "peg:0:0|hole:1:0|..." */
  public static fromSerialized(str: string, width: number, height: number): Board {
    const board = new Board(width, height, []);
    board.tiles = str.split('|').filter(Boolean).map(part => {
      const [typeStr, xStr, yStr] = part.split(':');
      const type: TileType = typeStr === 'peg' ? 'peg' : 'hole';
      return new Tile(type, Number(xStr), Number(yStr));
    });
    board.selectedTile = board.tiles.find(t => t.type === 'peg') || null;
    board.rebuildTileIndex();
    board.moveHistory = [board.snapshotTiles()];
    board.moveIndex = 0;
    return board;
  }

  public serialize(): string {
    return this.tiles.map(t => `${t.type}:${t.position.x}:${t.position.y}`).join('|');
  }

  public clone(): Board {
    return Board.fromSerialized(this.serialize(), this.width, this.height);
  }

  public getTileAt(x: number, y: number): Tile | null {
    return (
      this.tileIndex.get(`${x}:${y}`) ??
      this.tiles.find(t => t.position.x === x && t.position.y === y) ??
      null
    );
  }

  public getValidMoves(): Move[] {
    const moves: Move[] = [];

    for (const tile of this.tiles) {
      if (tile.type !== 'peg') continue;

      for (const dir of DIRECTIONS) {
        const jumpX = tile.position.x + dir.x;
        const jumpY = tile.position.y + dir.y;
        const landX = tile.position.x + 2 * dir.x;
        const landY = tile.position.y + 2 * dir.y;

        if (landX < 0 || landX >= this.width || landY < 0 || landY >= this.height) continue;

        const jumpTile = this.getTileAt(jumpX, jumpY);
        const landTile = this.getTileAt(landX, landY);

        if (jumpTile && jumpTile.type === 'peg' && landTile && landTile.type === 'hole') {
          moves.push({ from: tile, jumpOver: jumpTile, to: landTile });
        }
      }
    }

    return moves;
  }

  public makeMove(move: Move): boolean {
    if (move.from.type !== 'peg' || move.jumpOver.type !== 'peg' || move.to.type !== 'hole') {
      return false;
    }
    // Geometry: three distinct tiles in a straight orthogonal line of length 2.
    if (move.from === move.jumpOver || move.jumpOver === move.to || move.from === move.to) {
      return false;
    }
    const dx = move.jumpOver.position.x - move.from.position.x;
    const dy = move.jumpOver.position.y - move.from.position.y;
    if (Math.abs(dx) + Math.abs(dy) !== 1) return false;
    if (
      move.to.position.x !== move.from.position.x + 2 * dx ||
      move.to.position.y !== move.from.position.y + 2 * dy
    ) {
      return false;
    }

    move.from.type = 'hole';
    move.jumpOver.type = 'hole';
    move.to.type = 'peg';

    this.tiles.forEach(t => (t.isSelected = false));
    this.selectedTile = move.to;

    // Drop any redo branch, then record the new state.
    this.moveHistory = this.moveHistory.slice(0, this.moveIndex + 1);
    this.moveHistory.push(this.snapshotTiles());
    this.moveIndex = this.moveHistory.length - 1;
    return true;
  }

  /** Joker-only move: place a peg on any hole without jumping over a peg. */
  public forceMove(from: Tile, to: Tile): boolean {
    if (from === to || from.type !== 'peg' || to.type !== 'hole') return false;

    from.type = 'hole';
    to.type = 'peg';

    this.tiles.forEach(t => (t.isSelected = false));
    this.selectedTile = to;

    this.moveHistory = this.moveHistory.slice(0, this.moveIndex + 1);
    this.moveHistory.push(this.snapshotTiles());
    this.moveIndex = this.moveHistory.length - 1;
    return true;
  }

  public undo(): boolean {
    if (this.moveIndex <= 0) return false;
    this.moveIndex--;
    this.restoreSnapshot(this.moveHistory[this.moveIndex]);
    return true;
  }

  public redo(): boolean {
    if (this.moveIndex >= this.moveHistory.length - 1) return false;
    this.moveIndex++;
    this.restoreSnapshot(this.moveHistory[this.moveIndex]);
    return true;
  }

  public getRemainingPegs(): number {
    return this.tiles.filter(t => t.type === 'peg').length;
  }
}
