/**
 * Interactive joker tutorial.
 *
 * The small demo board is intentionally isolated from the real level: it never
 * touches the player's board or inventory. Tapping the highlighted cells shows
 * what the joker does before the player commits to spending it.
 */

import * as PIXI from 'pixi.js';
import type { Joker, JokerType } from '../core/joker-system';
import { UIButton, makeText } from './ui';
import { visuals } from './visuals';
import { t } from '../i18n';

/** Fully resolved tutorial guide text (see jokerGuide()). */
export interface JokerGuide {
  summary: string;
  steps: string[];
}

/** Translation-key form of a tutorial guide (JOKER_GUIDES entries). */
export interface JokerGuideKeys {
  summaryKey: string;
  stepKeys: string[];
  hintKey: string;
}

export const JOKER_GUIDES: Record<JokerType, JokerGuideKeys> = {
  rocket: {
    summaryKey: 'jokerGuide.rocket.summary',
    stepKeys: ['jokerGuide.rocket.step1', 'jokerGuide.rocket.step2', 'jokerGuide.rocket.step3'],
    hintKey: 'jokerGuide.rocket.hint',
  },
  bomb: {
    summaryKey: 'jokerGuide.bomb.summary',
    stepKeys: ['jokerGuide.bomb.step1', 'jokerGuide.bomb.step2'],
    hintKey: 'jokerGuide.bomb.hint',
  },
  magnet: {
    summaryKey: 'jokerGuide.magnet.summary',
    stepKeys: ['jokerGuide.magnet.step1', 'jokerGuide.magnet.step2', 'jokerGuide.magnet.step3'],
    hintKey: 'jokerGuide.magnet.hint',
  },
  shield: {
    summaryKey: 'jokerGuide.shield.summary',
    stepKeys: ['jokerGuide.shield.step1', 'jokerGuide.shield.step2'],
    hintKey: 'jokerGuide.shield.hint',
  },
  reverse: {
    summaryKey: 'jokerGuide.reverse.summary',
    stepKeys: ['jokerGuide.reverse.step1', 'jokerGuide.reverse.step2'],
    hintKey: 'jokerGuide.reverse.hint',
  },
  'extra-move': {
    summaryKey: 'jokerGuide.extra-move.summary',
    stepKeys: ['jokerGuide.extra-move.step1', 'jokerGuide.extra-move.step2', 'jokerGuide.extra-move.step3'],
    hintKey: 'jokerGuide.extra-move.hint',
  },
  sweep: {
    summaryKey: 'jokerGuide.sweep.summary',
    stepKeys: ['jokerGuide.sweep.step1', 'jokerGuide.sweep.step2'],
    hintKey: 'jokerGuide.sweep.hint',
  },
  combo: {
    summaryKey: 'jokerGuide.combo.summary',
    stepKeys: ['jokerGuide.combo.step1', 'jokerGuide.combo.step2'],
    hintKey: 'jokerGuide.combo.hint',
  },
  portal: {
    summaryKey: 'jokerGuide.portal.summary',
    stepKeys: ['jokerGuide.portal.step1', 'jokerGuide.portal.step2', 'jokerGuide.portal.step3'],
    hintKey: 'jokerGuide.portal.hint',
  },
};

/** Resolved (localized) tutorial guide for a joker type. */
export function jokerGuide(type: JokerType): JokerGuide {
  const guide = JOKER_GUIDES[type];
  return {
    summary: t(guide.summaryKey),
    steps: guide.stepKeys.map(key => t(key)),
  };
}

type CellKind = 'peg' | 'hole';

const GRID = 4;

const BASE_GRID: CellKind[][] = [
  ['peg', 'peg', 'peg', 'peg'],
  ['peg', 'hole', 'peg', 'peg'],
  ['peg', 'peg', 'peg', 'hole'],
  ['peg', 'peg', 'peg', 'peg'],
];

interface CellView {
  col: number;
  row: number;
  root: PIXI.Container;
  content: PIXI.Container;
  ring: PIXI.Sprite;
}

interface Tween {
  elapsed: number;
  duration: number;
  update: (progress: number) => void;
  done?: () => void;
}

interface Burst {
  sprite: PIXI.Sprite;
  elapsed: number;
  lifespan: number;
  startScale: number;
  endScale: number;
}

interface Jump {
  from: CellView;
  over: CellView;
  to: CellView;
  dx: number;
  dy: number;
}

export interface JokerDemoHandle {
  view: PIXI.Container;
  getStatus(): string;
  getCells(): Array<{ x: number; y: number; kind: CellKind; col: number; row: number }>;
  destroy(): void;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

export function createJokerDemo(
  joker: Joker,
  width: number,
  height: number,
  ticker: PIXI.Ticker
): JokerDemoHandle {
  const guideHint = t(JOKER_GUIDES[joker.type].hintKey);
  const view = new PIXI.Container();
  const gap = 6;
  const footer = 34;
  const boardArea = Math.max(76, height - footer);
  const cellSize = Math.max(
    18,
    Math.min(
      52,
      Math.floor(
        Math.min(
          (width - 16 - gap * (GRID - 1)) / GRID,
          (boardArea - 12 - gap * (GRID - 1)) / GRID
        )
      )
    )
  );
  const boardSize = cellSize * GRID + gap * (GRID - 1);
  const boardX = (width - boardSize) / 2;
  const boardY = Math.max(6, (boardArea - boardSize) / 2);

  const background = new PIXI.Graphics();
  background
    .roundRect(boardX - 10, boardY - 10, boardSize + 20, boardSize + 20, 16)
    .fill({ color: 0x0a1224, alpha: 0.92 })
    .stroke({ width: 1.4, color: 0x2e4779, alpha: 0.9 });
  background
    .roundRect(boardX - 6, boardY - 6, boardSize + 12, boardSize * 0.32, 12)
    .fill({ color: 0xffffff, alpha: 0.03 });
  view.addChild(background);

  const grid: CellKind[][] = BASE_GRID.map(row => [...row]);
  const cells: CellView[] = [];
  const fxLayer = new PIXI.Container();
  const timers: number[] = [];
  const tweens: Tween[] = [];
  const bursts: Burst[] = [];
  let solved = false;
  let busy = false;
  let pendingSource: CellView | null = null;
  let disposed = false;
  let pulseTime = 0;

  const statusText = makeText('', {
    fontSize: 10,
    fill: 0xaeb8d0,
    wordWrap: true,
    wordWrapWidth: Math.max(90, width - 92),
    lineHeight: 12,
  });
  statusText.position.set(0, height - 26);
  view.addChild(statusText);

  const replayButton = new UIButton(t('jokerDemo.replay'), () => resetDemo(), {
    width: 82,
    height: 24,
    fontSize: 10,
    fill: 0x203055,
    stroke: 0x5b74b3,
  });
  replayButton.position.set(width - 82, height - 30);
  view.addChild(replayButton);

  function setStatus(message: string, color = 0xaeb8d0): void {
    statusText.text = message;
    statusText.style.fill = color;
    const live = document.getElementById('a11y-status');
    if (live && live.textContent !== message) live.textContent = message;
  }

  function after(ms: number, callback: () => void): void {
    const id = window.setTimeout(() => {
      if (disposed) return;
      callback();
    }, ms);
    timers.push(id);
  }

  function tween(duration: number, update: (progress: number) => void, done?: () => void): void {
    tweens.push({ elapsed: 0, duration, update, done });
  }

  function burst(cell: CellView, color: number, scale = 1.35): void {
    const sprite = new PIXI.Sprite(visuals.glow);
    sprite.anchor.set(0.5);
    sprite.position.copyFrom(cell.root.position);
    sprite.width = cellSize * 0.9;
    sprite.height = cellSize * 0.9;
    sprite.tint = color;
    sprite.alpha = 0.9;
    sprite.blendMode = 'add';
    fxLayer.addChild(sprite);
    bursts.push({
      sprite,
      elapsed: 0,
      lifespan: 430,
      startScale: 0.55,
      endScale: scale,
    });
  }

  function syncCell(cell: CellView): void {
    cell.content.removeChildren().forEach(child => child.destroy());
    const kind = grid[cell.row][cell.col];
    const sprite = new PIXI.Sprite(kind === 'peg' ? visuals.peg : visuals.socket);
    sprite.anchor.set(0.5);
    const size = cellSize * (kind === 'peg' ? 0.78 : 0.68);
    sprite.width = size;
    sprite.height = size;
    cell.content.addChild(sprite);
  }

  function cellAt(col: number, row: number): CellView | null {
    return cells.find(cell => cell.col === col && cell.row === row) ?? null;
  }

  function kindAt(col: number, row: number): CellKind | null {
    if (col < 0 || col >= GRID || row < 0 || row >= GRID) return null;
    return grid[row][col];
  }

  function targetCells(): CellView[] {
    if (solved || busy) return [];
    switch (joker.type) {
      case 'shield':
      case 'reverse':
        return cells;
      case 'magnet':
      case 'portal':
      case 'extra-move':
        return pendingSource
          ? cells.filter(cell => grid[cell.row][cell.col] === 'hole')
          : cells.filter(cell => grid[cell.row][cell.col] === 'peg');
      default:
        return cells.filter(cell => grid[cell.row][cell.col] === 'peg');
    }
  }

  function refreshHints(): void {
    const targets = new Set(targetCells());
    const pickTarget = Boolean(
      pendingSource && ['magnet', 'portal', 'extra-move'].includes(joker.type)
    );
    for (const cell of cells) {
      const active = targets.has(cell);
      cell.ring.visible = active;
      cell.ring.alpha = active ? 0.34 : 0;
      cell.ring.tint = pickTarget ? 0x7ef9e4 : joker.type === 'shield' || joker.type === 'reverse' ? 0x9cb7ff : 0xffd166;
    }
  }

  function syncAll(): void {
    for (const cell of cells) syncCell(cell);
  }

  function getJumps(): Jump[] {
    const result: Jump[] = [];
    const directions = [
      { dx: 0, dy: -1 },
      { dx: 1, dy: 0 },
      { dx: 0, dy: 1 },
      { dx: -1, dy: 0 },
    ];
    for (let row = 0; row < GRID; row++) {
      for (let col = 0; col < GRID; col++) {
        if (grid[row][col] !== 'peg') continue;
        for (const { dx, dy } of directions) {
          const overKind = kindAt(col + dx, row + dy);
          const landKind = kindAt(col + 2 * dx, row + 2 * dy);
          if (overKind !== 'peg' || landKind !== 'hole') continue;
          const from = cellAt(col, row);
          const over = cellAt(col + dx, row + dy);
          const to = cellAt(col + 2 * dx, row + 2 * dy);
          if (from && over && to) result.push({ from, over, to, dx, dy });
        }
      }
    }
    return result;
  }

  function performJump(jump: Jump): void {
    grid[jump.from.row][jump.from.col] = 'hole';
    grid[jump.over.row][jump.over.col] = 'hole';
    grid[jump.to.row][jump.to.col] = 'peg';
    syncCell(jump.from);
    syncCell(jump.over);
    syncCell(jump.to);
    burst(jump.from, 0xffd166, 1.1);
    burst(jump.over, 0xffd166, 0.9);
    burst(jump.to, 0x7ef9e4, 1.45);
  }

  function finish(message: string, color = 0x7cf57c): void {
    busy = false;
    solved = true;
    pendingSource = null;
    setStatus(message, color);
    refreshHints();
  }

  function clearCells(targets: CellView[], message: string): void {
    busy = true;
    setStatus(t('jokerDemo.working'), 0xffd166);
    for (const cell of targets) {
      cell.ring.visible = true;
      cell.ring.tint = 0xffb454;
      cell.ring.alpha = 0.95;
      burst(cell, 0xffc773, 1.4);
    }
    after(380, () => {
      for (const cell of targets) {
        grid[cell.row][cell.col] = 'hole';
        syncCell(cell);
      }
      finish(message);
    });
  }

  function sortedPegsFrom(origin: CellView): CellView[] {
    return cells
      .filter(cell => grid[cell.row][cell.col] === 'peg')
      .sort((a, b) => {
        const da = Math.hypot(a.col - origin.col, a.row - origin.row);
        const db = Math.hypot(b.col - origin.col, b.row - origin.row);
        return da - db;
      });
  }

  function rocketDemo(origin: CellView): void {
    const rowCells = cells.filter(
      cell => cell.row === origin.row && grid[cell.row][cell.col] === 'peg'
    );
    const colCells = cells.filter(
      cell => cell.col === origin.col && grid[cell.row][cell.col] === 'peg'
    );
    const line = (rowCells.length >= colCells.length ? rowCells : colCells).sort(
      (a, b) =>
        Math.hypot(a.col - origin.col, a.row - origin.row) -
        Math.hypot(b.col - origin.col, b.row - origin.row)
    );
    clearCells(line.slice(0, 3), t('jokerDemo.rocketDone'));
  }

  function bombDemo(origin: CellView): void {
    clearCells(sortedPegsFrom(origin).slice(0, 3), t('jokerDemo.bombDone'));
  }

  function sweepDemo(origin: CellView): void {
    clearCells(sortedPegsFrom(origin).slice(0, 2), t('jokerDemo.sweepDone'));
  }

  function comboDemo(origin: CellView): void {
    const jumps = getJumps();
    if (jumps.length === 0) {
      clearCells(sortedPegsFrom(origin).slice(0, 2), t('jokerDemo.comboFallback'));
      return;
    }
    busy = true;
    const first =
      jumps.find(jump => jump.from === origin || jump.over === origin) ?? jumps[0];
    setStatus(t('jokerDemo.comboFirst'), 0x7cf57c);
    performJump(first);
    after(420, () => {
      const next = getJumps()[0];
      if (next) {
        performJump(next);
        setStatus(t('jokerDemo.comboSecond'), 0x7cf57c);
      }
      after(340, () => {
        finish(next ? t('jokerDemo.comboDone') : t('jokerDemo.comboSingle'));
      });
    });
  }

  function moveDemo(from: CellView, to: CellView, portal: boolean): void {
    busy = true;
    setStatus(
      portal ? t('jokerDemo.portalMoving') : t('jokerDemo.moving'),
      0x7ef9e4
    );
    const start = from.root.position.clone();
    const end = to.root.position.clone();
    const ghost = new PIXI.Sprite(visuals.peg);
    ghost.anchor.set(0.5);
    ghost.width = cellSize * 0.78;
    ghost.height = cellSize * 0.78;
    ghost.position.copyFrom(start);
    if (portal) ghost.tint = 0x7ef9e4;
    fxLayer.addChild(ghost);
    burst(from, 0x7ef9e4, 1.1);
    tween(
      420,
      progress => {
        const eased = easeOutCubic(progress);
        ghost.position.x = start.x + (end.x - start.x) * eased;
        ghost.position.y = start.y + (end.y - start.y) * eased;
        const lift = portal ? 0.35 + Math.sin(progress * Math.PI) * 0.35 : 1;
        ghost.scale.set(lift);
        ghost.rotation = portal ? progress * Math.PI * 2 : 0;
        ghost.alpha = portal ? 0.55 + Math.sin(progress * Math.PI) * 0.45 : 1;
      },
      () => {
        ghost.destroy();
        grid[from.row][from.col] = 'hole';
        grid[to.row][to.col] = 'peg';
        syncCell(from);
        syncCell(to);
        burst(to, 0x7ef9e4, 1.4);
        finish(
          portal
            ? t('jokerDemo.portalDone')
            : joker.type === 'extra-move'
              ? t('jokerDemo.extraMoveDone')
              : t('jokerDemo.magnetDone')
        );
      }
    );
  }

  function shieldDemo(origin: CellView): void {
    busy = true;
    const shield = new PIXI.Sprite(visuals.ring);
    shield.anchor.set(0.5);
    shield.position.copyFrom(origin.root.position);
    shield.width = cellSize * 1.3;
    shield.height = cellSize * 1.3;
    shield.tint = 0x7ef9e4;
    shield.alpha = 0.95;
    shield.blendMode = 'add';
    fxLayer.addChild(shield);

    const bolt = makeText('⚡', { fontSize: Math.max(18, cellSize * 0.7), fill: 0xffd166 });
    bolt.anchor.set(0.5);
    bolt.position.set(origin.root.position.x, origin.root.position.y - cellSize * 2.2);
    fxLayer.addChild(bolt);
    setStatus(t('jokerDemo.jokeComing'), 0xffaa66);
    tween(
      460,
      progress => {
        bolt.position.y = origin.root.position.y - cellSize * (2.2 - progress * 1.45);
        bolt.alpha = 1 - progress * 0.25;
        shield.scale.set(1 + Math.sin(progress * Math.PI) * 0.18);
      },
      () => {
        bolt.destroy();
        burst(origin, 0x7ef9e4, 1.6);
        tween(
          260,
          progress => {
            shield.alpha = 0.95 - progress * 0.9;
            shield.scale.set(1.18 + progress * 0.5);
          },
          () => {
            shield.destroy();
            finish(t('jokerDemo.shieldDone'));
          }
        );
      }
    );
  }

  function reverseDemo(origin: CellView): void {
    busy = true;
    const icon = makeText('🔄', { fontSize: Math.max(20, cellSize * 0.78), fill: 0xffd166 });
    icon.anchor.set(0.5);
    icon.position.copyFrom(origin.root.position);
    fxLayer.addChild(icon);
    const bolt = makeText('⚡', { fontSize: Math.max(16, cellSize * 0.6), fill: 0xff7b7b });
    bolt.anchor.set(0.5);
    bolt.position.set(origin.root.position.x, origin.root.position.y - cellSize * 2);
    fxLayer.addChild(bolt);
    setStatus(t('jokerDemo.jokeReversing'), 0xffaa66);
    tween(
      520,
      progress => {
        icon.rotation = progress * Math.PI * 2;
        bolt.position.y = origin.root.position.y - cellSize * (2 - progress * 1.4);
        bolt.tint = progress < 0.5 ? 0xff7b7b : 0xffd166;
      },
      () => {
        bolt.destroy();
        burst(origin, 0xffd166, 1.5);
        tween(
          240,
          progress => {
            icon.scale.set(1 + progress * 0.3);
            icon.alpha = 1 - progress;
          },
          () => {
            icon.destroy();
            finish(t('jokerDemo.reverseDone'));
          }
        );
      }
    );
  }

  function handleTap(cell: CellView): void {
    if (disposed || solved || busy) return;
    const kind = grid[cell.row][cell.col];

    switch (joker.type) {
      case 'magnet':
      case 'portal':
      case 'extra-move':
        if (!pendingSource) {
          if (kind !== 'peg') return;
          pendingSource = cell;
          cell.ring.visible = true;
          cell.ring.tint = 0xffd166;
          setStatus(t('jokerDemo.nowTapHole'), 0x7ef9e4);
          refreshHints();
          return;
        }
        if (cell === pendingSource) {
          pendingSource = null;
          setStatus(guideHint, 0xaeb8d0);
          refreshHints();
          return;
        }
        if (kind !== 'hole') {
          setStatus(t('jokerDemo.mustTapHole'), 0xffaa66);
          return;
        }
        moveDemo(pendingSource, cell, joker.type === 'portal');
        return;
      case 'shield':
        shieldDemo(cell);
        return;
      case 'reverse':
        reverseDemo(cell);
        return;
      case 'rocket':
        rocketDemo(cell);
        return;
      case 'bomb':
        bombDemo(cell);
        return;
      case 'sweep':
        sweepDemo(cell);
        return;
      case 'combo':
        comboDemo(cell);
        return;
      default:
        return;
    }
  }

  function resetDemo(): void {
    for (const id of timers) window.clearTimeout(id);
    timers.length = 0;
    tweens.length = 0;
    for (const item of bursts) {
      item.sprite.parent?.removeChild(item.sprite);
      item.sprite.destroy();
    }
    bursts.length = 0;
    fxLayer.removeChildren().forEach(child => child.destroy({ children: true }));
    for (let row = 0; row < GRID; row++) {
      grid[row] = [...BASE_GRID[row]];
    }
    syncAll();
    solved = false;
    busy = false;
    pendingSource = null;
    setStatus(guideHint, 0xaeb8d0);
    refreshHints();
  }

  for (let row = 0; row < GRID; row++) {
    for (let col = 0; col < GRID; col++) {
      const root = new PIXI.Container();
      root.position.set(
        boardX + col * (cellSize + gap) + cellSize / 2,
        boardY + row * (cellSize + gap) + cellSize / 2
      );

      const disc = new PIXI.Sprite(visuals.disc);
      disc.anchor.set(0.5);
      disc.width = cellSize;
      disc.height = cellSize;
      root.addChild(disc);

      const ring = new PIXI.Sprite(visuals.ring);
      ring.anchor.set(0.5);
      ring.width = cellSize * 1.12;
      ring.height = cellSize * 1.12;
      ring.tint = 0xffd166;
      ring.alpha = 0;
      ring.visible = false;
      ring.blendMode = 'add';
      root.addChild(ring);

      const content = new PIXI.Container();
      root.addChild(content);

      root.eventMode = 'static';
      root.cursor = 'pointer';
      root.hitArea = new PIXI.Rectangle(-cellSize / 2, -cellSize / 2, cellSize, cellSize);

      const cell: CellView = { col, row, root, content, ring };
      root.on('pointertap', () => handleTap(cell));
      root.on('pointerover', () => {
        if (solved || busy) return;
        root.scale.set(1.06);
      });
      root.on('pointerout', () => {
        root.scale.set(1);
      });

      cells.push(cell);
      view.addChild(root);
    }
  }

  view.addChild(fxLayer);
  syncAll();
  setStatus(guideHint, 0xaeb8d0);
  refreshHints();

  const onTick = (): void => {
    if (disposed) return;
    const delta = ticker.deltaMS;
    pulseTime += delta / 1000;

    for (let i = bursts.length - 1; i >= 0; i--) {
      const item = bursts[i];
      item.elapsed += delta;
      const progress = Math.min(1, item.elapsed / item.lifespan);
      const scale = item.startScale + (item.endScale - item.startScale) * easeOutCubic(progress);
      item.sprite.scale.set(scale);
      item.sprite.alpha = 0.9 * (1 - progress);
      if (progress >= 1) {
        item.sprite.parent?.removeChild(item.sprite);
        item.sprite.destroy();
        bursts.splice(i, 1);
      }
    }

    for (let i = tweens.length - 1; i >= 0; i--) {
      const item = tweens[i];
      item.elapsed += delta;
      const progress = Math.min(1, item.elapsed / item.duration);
      item.update(progress);
      if (progress >= 1) {
        tweens.splice(i, 1);
        item.done?.();
      }
    }

    for (const cell of cells) {
      if (!cell.ring.visible) continue;
      const base = cell.ring.tint === 0x7ef9e4 ? 0.28 : 0.24;
      cell.ring.alpha = base + Math.sin(pulseTime * 4 + cell.col * 0.6 + cell.row * 0.4) * 0.16;
    }
  };

  ticker.add(onTick);

  return {
    view,
    getStatus: () => statusText.text,
    getCells: () =>
      cells.map(cell => ({
        x: Math.round(view.x + cell.root.x),
        y: Math.round(view.y + cell.root.y),
        kind: grid[cell.row][cell.col],
        col: cell.col,
        row: cell.row,
      })),
    destroy: () => {
      if (disposed) return;
      disposed = true;
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
      ticker.remove(onTick);
      // The overlay layer owns the display objects and destroys them with
      // the rest of the panel when it is rebuilt.
    },
  };
}
