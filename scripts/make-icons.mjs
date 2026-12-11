import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = resolve(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const MASK = [
  [0, 0, 1, 1, 1, 0, 0],
  [0, 0, 1, 1, 1, 0, 0],
  [1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1],
  [1, 1, 1, 1, 1, 1, 1],
  [0, 0, 1, 1, 1, 0, 0],
  [0, 0, 1, 1, 1, 0, 0],
];

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([length, typeBuf, data, crcBuf]);
}

function png(width, height, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }

  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function renderIcon(size, maskable) {
  const buf = Buffer.alloc(size * size * 4);
  const scale = size / 512;
  const margin = maskable ? 72 : 40;
  const board = size - margin * 2;
  const step = board / 7;
  const pegRadius = step * 0.36;
  const centerX = size / 2;
  const centerY = size / 2;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const t = y / size;
      let r = lerp(11, 27, t);
      let g = lerp(15, 36, t);
      let b = lerp(32, 68, t);

      // Soft vignette / glow.
      const dx = (x - centerX) / size;
      const dy = (y - centerY) / size;
      const glow = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) * 1.7);
      r += glow * 24;
      g += glow * 30;
      b += glow * 52;

      // Board pegs.
      for (let row = 0; row < 7; row++) {
        for (let col = 0; col < 7; col++) {
          if (!MASK[row][col]) continue;
          const px = margin + col * step + step / 2;
          const py = margin + row * step + step / 2;
          const dist = Math.hypot(x - px, y - py);
          const isCenter = row === 3 && col === 3;

          if (isCenter) {
            if (dist < pegRadius * 0.82) {
              r = 5; g = 8; b = 18;
            } else if (dist < pegRadius) {
              r = 52; g = 70; b = 112;
            }
          } else if (dist < pegRadius) {
            const light = Math.max(0, 1 - dist / pegRadius);
            r = lerp(196, 255, light);
            g = lerp(138, 224, light);
            b = lerp(38, 130, light);
          }
        }
      }

      const i = (y * size + x) * 4;
      buf[i] = Math.max(0, Math.min(255, Math.round(r)));
      buf[i + 1] = Math.max(0, Math.min(255, Math.round(g)));
      buf[i + 2] = Math.max(0, Math.min(255, Math.round(b)));
      buf[i + 3] = 255;
    }
  }

  return png(size, size, buf);
}

for (const [name, size, maskable] of [
  ['icon-192.png', 192, false],
  ['icon-512.png', 512, false],
  ['maskable-512.png', 512, true],
]) {
  writeFileSync(resolve(outDir, name), renderIcon(size, maskable));
  console.log(`wrote public/icons/${name}`);
}

// Simple SVG version for browsers that prefer vector icons.
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <defs><radialGradient id="g" cx="50%" cy="40%" r="70%">
    <stop offset="0%" stop-color="#1b2444"/><stop offset="100%" stop-color="#0d1124"/>
  </radialGradient></defs>
  <rect width="512" height="512" rx="96" fill="url(#g)"/>
  <g fill="#f6c445" stroke="#8f5d10" stroke-width="4">
    ${MASK.flatMap((row, y) => row.map((cell, x) => {
      if (!cell) return '';
      const px = 40 + x * (432 / 7) + 432 / 14;
      const py = 40 + y * (432 / 7) + 432 / 14;
      const r = (432 / 7) * 0.36;
      return x === 3 && y === 3
        ? `<circle cx="${px}" cy="${py}" r="${r}" fill="#070b14" stroke="#33446e"/>`
        : `<circle cx="${px}" cy="${py}" r="${r}"/>`;
    })).join('')}
  </g>
</svg>`;
writeFileSync(resolve(outDir, 'icon.svg'), svg);
console.log('wrote public/icons/icon.svg');
