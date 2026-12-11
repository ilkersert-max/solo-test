/**
 * Procedural art for the board, pegs and backdrop.
 *
 * Everything is drawn once into offscreen canvases and uploaded as textures.
 * That keeps the scene crisp and lets us use real gradients, specular highlights
 * and soft shadows without shipping binary art assets.
 *
 * Board elements (plate, socket, peg, disc) are tinted by the active board
 * theme (neon / marble / wood, persisted in core/settings); glow/ring/spark
 * and the backdrop are theme-independent. Textures are cached per theme, so
 * switching themes only redraws the small board textures, never the backdrop.
 */

import * as PIXI from 'pixi.js';
import { getBoardTheme, type BoardThemeId } from '../core/settings';

interface ThemePalette {
  plateBase: [string, string, string];
  plateStroke: string;
  plateInnerStroke: string;
  grain: boolean;
  socketRim: [string, string, string];
  socketHole: [string, string, string];
  socketArc: string;
  discBase: [string, string, string];
  discArc: string;
  discStroke: string;
  discInner: string;
  pegBody: [string, string, string, string, string, string];
  pegRim: string;
  pegGroove: string;
  pegUnder: string;
}

const THEME_PALETTES: Record<BoardThemeId, ThemePalette> = {
  neon: {
    plateBase: ['#223258', '#172142', '#0b1226'],
    plateStroke: 'rgba(116, 149, 216, 0.42)',
    plateInnerStroke: 'rgba(4, 8, 18, 0.45)',
    grain: false,
    socketRim: ['#2b3d68', '#121a31', '#060a15'],
    socketHole: ['#050810', '#020409', '#0a1222'],
    socketArc: 'rgba(120, 160, 230, 0.18)',
    discBase: ['#26375e', '#16213f', '#0a1022'],
    discArc: 'rgba(255, 255, 255, 0.12)',
    discStroke: 'rgba(116, 149, 216, 0.42)',
    discInner: 'rgba(126, 249, 228, 0.1)',
    pegBody: ['#fff8cb', '#ffe687', '#f7c443', '#d99318', '#9b5c06', '#623703'],
    pegRim: 'rgba(255, 226, 146, 0.55)',
    pegGroove: 'rgba(109, 63, 5, 0.38)',
    pegUnder: 'rgba(255, 206, 102, 0.3)',
  },
  marble: {
    plateBase: ['#e9e2cf', '#c9bb9b', '#98835f'],
    plateStroke: 'rgba(95, 80, 55, 0.65)',
    plateInnerStroke: 'rgba(70, 58, 38, 0.4)',
    grain: false,
    socketRim: ['#cbbd9d', '#9c8a68', '#5f5138'],
    socketHole: ['#6e6046', '#463b27', '#241d10'],
    socketArc: 'rgba(255, 255, 255, 0.5)',
    discBase: ['#e6ddc6', '#bfb091', '#94805e'],
    discArc: 'rgba(255, 255, 255, 0.4)',
    discStroke: 'rgba(95, 80, 55, 0.6)',
    discInner: 'rgba(255, 255, 255, 0.3)',
    pegBody: ['#fffdf4', '#efdcb2', '#d3b67f', '#a98a58', '#7d6339', '#54401f'],
    pegRim: 'rgba(255, 250, 235, 0.85)',
    pegGroove: 'rgba(85, 68, 40, 0.55)',
    pegUnder: 'rgba(140, 115, 70, 0.55)',
  },
  wood: {
    plateBase: ['#6e4525', '#53331a', '#33200f'],
    plateStroke: 'rgba(30, 17, 6, 0.65)',
    plateInnerStroke: 'rgba(30, 17, 6, 0.5)',
    grain: true,
    socketRim: ['#6b4423', '#4a2d15', '#2c1a0c'],
    socketHole: ['#1d1108', '#120904', '#080402'],
    socketArc: 'rgba(255, 214, 160, 0.35)',
    discBase: ['#7d5229', '#5f3c1d', '#3d2612'],
    discArc: 'rgba(255, 220, 170, 0.2)',
    discStroke: 'rgba(46, 26, 10, 0.55)',
    discInner: 'rgba(255, 220, 170, 0.12)',
    pegBody: ['#ffe9c4', '#f3c37e', '#d99a4e', '#b9772f', '#8a5518', '#5f3a0d'],
    pegRim: 'rgba(255, 220, 160, 0.6)',
    pegGroove: 'rgba(70, 40, 8, 0.5)',
    pegUnder: 'rgba(255, 205, 130, 0.4)',
  },
};

let activeTheme: BoardThemeId = getBoardTheme();

export function setVisualTheme(theme: BoardThemeId): void {
  activeTheme = theme;
}

export function getVisualTheme(): BoardThemeId {
  return activeTheme;
}

function palette(): ThemePalette {
  return THEME_PALETTES[activeTheme];
}

const cache = new Map<string, PIXI.Texture>();

function roundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

function texture(key: string, size: number, draw: (ctx: CanvasRenderingContext2D, size: number) => void): PIXI.Texture {
  const existing = cache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas context unavailable');
  draw(ctx, size);

  const created = new PIXI.Texture({
    source: new PIXI.CanvasSource({ resource: canvas }),
  });
  cache.set(key, created);
  return created;
}

function themed(key: string): string {
  return `${key}-${activeTheme}-v1`;
}

function drawPlate(ctx: CanvasRenderingContext2D, size: number): void {
  const pal = palette();
  const pad = size * 0.035;
  const edge = size - pad * 2;
  const radius = size * 0.16;

  const base = ctx.createLinearGradient(0, pad, 0, size - pad);
  base.addColorStop(0, pal.plateBase[0]);
  base.addColorStop(0.45, pal.plateBase[1]);
  base.addColorStop(1, pal.plateBase[2]);
  roundedRect(ctx, pad, pad, edge, edge, radius);
  ctx.fillStyle = base;
  ctx.fill();

  if (pal.grain) {
    // Subtle wood grain: a few wavy strokes clipped to the plate body.
    ctx.save();
    roundedRect(ctx, pad, pad, edge, edge, radius);
    ctx.clip();
    ctx.strokeStyle = 'rgba(25, 13, 4, 0.28)';
    ctx.lineWidth = Math.max(1, size * 0.008);
    for (let i = 0; i < 5; i++) {
      const y = pad + edge * (0.16 + i * 0.17);
      ctx.beginPath();
      ctx.moveTo(pad, y);
      ctx.quadraticCurveTo(size * 0.5, y + size * 0.018, size - pad, y - size * 0.01);
      ctx.stroke();
    }
    ctx.restore();
  }

  roundedRect(ctx, pad, pad, edge, edge, radius);
  ctx.strokeStyle = pal.plateStroke;
  ctx.lineWidth = Math.max(1, size * 0.012);
  ctx.stroke();

  roundedRect(ctx, pad + size * 0.02, pad + size * 0.02, edge - size * 0.04, edge - size * 0.04, radius * 0.86);
  ctx.strokeStyle = pal.plateInnerStroke;
  ctx.lineWidth = Math.max(1, size * 0.008);
  ctx.stroke();
}

function drawSocket(ctx: CanvasRenderingContext2D, size: number): void {
  const pal = palette();
  const c = size / 2;
  const outer = size * 0.42;
  const inner = size * 0.31;

  const rim = ctx.createRadialGradient(c, c - outer * 0.2, outer * 0.2, c, c, outer);
  rim.addColorStop(0, pal.socketRim[0]);
  rim.addColorStop(0.7, pal.socketRim[1]);
  rim.addColorStop(1, pal.socketRim[2]);
  ctx.beginPath();
  ctx.arc(c, c, outer, 0, Math.PI * 2);
  ctx.fillStyle = rim;
  ctx.fill();

  const hole = ctx.createRadialGradient(c - inner * 0.15, c - inner * 0.25, inner * 0.08, c, c, inner);
  hole.addColorStop(0, pal.socketHole[0]);
  hole.addColorStop(0.68, pal.socketHole[1]);
  hole.addColorStop(1, pal.socketHole[2]);
  ctx.beginPath();
  ctx.arc(c, c, inner, 0, Math.PI * 2);
  ctx.fillStyle = hole;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c, inner * 0.92, Math.PI * 1.08, Math.PI * 1.92);
  ctx.strokeStyle = pal.socketArc;
  ctx.lineWidth = Math.max(1, size * 0.012);
  ctx.stroke();
}

const PEG_STOPS = [0, 0.18, 0.48, 0.76, 0.92, 1] as const;

function drawPeg(ctx: CanvasRenderingContext2D, size: number): void {
  const pal = palette();
  const c = size / 2;
  const r = size * 0.36;

  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.62)';
  ctx.shadowBlur = size * 0.09;
  ctx.shadowOffsetY = size * 0.045;

  const body = ctx.createRadialGradient(
    c - r * 0.36,
    c - r * 0.42,
    r * 0.08,
    c,
    c,
    r * 1.02
  );
  pal.pegBody.forEach((color, i) => body.addColorStop(PEG_STOPS[i], color));
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fillStyle = body;
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(c, c, r * 0.99, 0, Math.PI * 2);
  ctx.strokeStyle = pal.pegRim;
  ctx.lineWidth = Math.max(1, size * 0.012);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c, c, r * 0.76, 0, Math.PI * 2);
  ctx.strokeStyle = pal.pegGroove;
  ctx.lineWidth = Math.max(1, size * 0.018);
  ctx.stroke();

  const shine = ctx.createRadialGradient(
    c - r * 0.42,
    c - r * 0.48,
    r * 0.02,
    c - r * 0.3,
    c - r * 0.36,
    r * 0.62
  );
  shine.addColorStop(0, 'rgba(255, 255, 255, 0.92)');
  shine.addColorStop(0.32, 'rgba(255, 255, 255, 0.3)');
  shine.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.beginPath();
  ctx.arc(c - r * 0.22, c - r * 0.28, r * 0.62, 0, Math.PI * 2);
  ctx.fillStyle = shine;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c + r * 0.5, r * 0.55, Math.PI * 0.12, Math.PI * 0.88);
  ctx.strokeStyle = pal.pegUnder;
  ctx.lineWidth = Math.max(1, size * 0.01);
  ctx.stroke();
}

function drawDisc(ctx: CanvasRenderingContext2D, size: number): void {
  const pal = palette();
  const c = size / 2;
  const r = size * 0.47;

  const base = ctx.createRadialGradient(c - r * 0.28, c - r * 0.36, r * 0.12, c, c, r);
  base.addColorStop(0, pal.discBase[0]);
  base.addColorStop(0.5, pal.discBase[1]);
  base.addColorStop(1, pal.discBase[2]);
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.fillStyle = base;
  ctx.fill();

  ctx.beginPath();
  ctx.arc(c, c, r * 0.9, Math.PI * 1.05, Math.PI * 1.85);
  ctx.strokeStyle = pal.discArc;
  ctx.lineWidth = Math.max(1, size * 0.03);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c, c, r - size * 0.01, 0, Math.PI * 2);
  ctx.strokeStyle = pal.discStroke;
  ctx.lineWidth = Math.max(1, size * 0.014);
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(c, c, r * 0.82, 0, Math.PI * 2);
  ctx.strokeStyle = pal.discInner;
  ctx.lineWidth = Math.max(1, size * 0.008);
  ctx.stroke();
}

function drawGlow(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  const glow = ctx.createRadialGradient(c, c, 1, c, c, c);
  glow.addColorStop(0, 'rgba(255, 255, 255, 1)');
  glow.addColorStop(0.22, 'rgba(255, 255, 255, 0.72)');
  glow.addColorStop(0.55, 'rgba(255, 255, 255, 0.2)');
  glow.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, size, size);
}

function drawRing(ctx: CanvasRenderingContext2D, size: number): void {
  const c = size / 2;
  const r = size * 0.37;

  ctx.save();
  ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
  ctx.shadowBlur = size * 0.1;
  ctx.beginPath();
  ctx.arc(c, c, r, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.92)';
  ctx.lineWidth = size * 0.055;
  ctx.stroke();
  ctx.restore();

  ctx.beginPath();
  ctx.arc(c, c, r * 0.82, 0, Math.PI * 2);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = size * 0.022;
  ctx.stroke();
}

function drawBackdrop(ctx: CanvasRenderingContext2D, size: number): void {
  const base = ctx.createLinearGradient(0, 0, 0, size);
  base.addColorStop(0, '#070c19');
  base.addColorStop(0.42, '#0c142a');
  base.addColorStop(0.72, '#0a1022');
  base.addColorStop(1, '#060a15');
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, size, size);

  const glows: Array<[number, number, number, string]> = [
    [0.1, 0.1, 0.48, 'rgba(69, 45, 140, 0.34)'],
    [0.92, 0.84, 0.5, 'rgba(17, 104, 118, 0.3)'],
    [0.52, 0.36, 0.42, 'rgba(34, 57, 124, 0.22)'],
  ];
  for (const [x, y, radius, color] of glows) {
    const gradient = ctx.createRadialGradient(x * size, y * size, 0, x * size, y * size, radius * size);
    gradient.addColorStop(0, color);
    gradient.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);
  }

  let seed = 987654321;
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 0xffffffff;
  };

  for (let i = 0; i < 150; i++) {
    const x = random() * size;
    const y = random() * size;
    const r = 0.5 + random() * 1.7;
    const alpha = 0.14 + random() * 0.5;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = `rgba(206, 226, 255, ${alpha})`;
    ctx.fill();
  }

  const vignette = ctx.createRadialGradient(size / 2, size / 2, size * 0.2, size / 2, size / 2, size * 0.78);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(0.72, 'rgba(2, 5, 14, 0.18)');
  vignette.addColorStop(1, 'rgba(2, 5, 14, 0.62)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, size, size);
}

export const visuals = {
  get peg(): PIXI.Texture {
    return texture(themed('peg'), 192, drawPeg);
  },
  get socket(): PIXI.Texture {
    return texture(themed('socket'), 128, drawSocket);
  },
  get plate(): PIXI.Texture {
    return texture(themed('plate'), 128, drawPlate);
  },
  get disc(): PIXI.Texture {
    return texture(themed('disc'), 128, drawDisc);
  },
  get glow(): PIXI.Texture {
    return texture('glow-v1', 128, drawGlow);
  },
  get ring(): PIXI.Texture {
    return texture('ring-v1', 128, drawRing);
  },
  get spark(): PIXI.Texture {
    return texture('spark-v1', 64, drawGlow);
  },
  get backdrop(): PIXI.Texture {
    return texture('backdrop-v2', 1536, drawBackdrop);
  },
};
