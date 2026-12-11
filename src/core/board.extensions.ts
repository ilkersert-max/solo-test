/**
 * Board helpers
 */

import { Board, Position, Tile } from './board';

export const BoardUtils = {
  fromSerialized(str: string, width: number, height: number): Board {
    return Board.fromSerialized(str, width, height);
  },

  isValidPosition(x: number, y: number, width: number, height: number): boolean {
    return x >= 0 && x < width && y >= 0 && y < height;
  },

  getNeighbors(x: number, y: number, width: number, height: number, radius = 1): Position[] {
    const neighbors: Position[] = [];
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx === 0 && dy === 0) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (BoardUtils.isValidPosition(nx, ny, width, height)) {
          neighbors.push({ x: nx, y: ny });
        }
      }
    }
    return neighbors;
  },

  countByPosition(tiles: Tile[], width: number, height: number) {
    let corner = 0;
    let edge = 0;
    let center = 0;
    for (const tile of tiles) {
      if (tile.type !== 'peg') continue;
      const isCorner =
        (tile.position.x === 0 || tile.position.x === width - 1) &&
        (tile.position.y === 0 || tile.position.y === height - 1);
      const isEdge =
        tile.position.x === 0 ||
        tile.position.x === width - 1 ||
        tile.position.y === 0 ||
        tile.position.y === height - 1;
      if (isCorner) corner++;
      else if (isEdge) edge++;
      else center++;
    }
    return { corner, edge, center };
  },
};
