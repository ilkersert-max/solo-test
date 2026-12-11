/**
 * Result share card: renders a 1080×1350 PNG on a canvas (no assets) and
 * shares it through the Web Share API when available, falling back to a
 * download. Native share on Android is added with the Capacitor packaging.
 */

import { formatNumber, t } from '../i18n';

export interface ResultCardData {
  playerName: string;
  modeLabel: string; // e.g. "Bölüm 12" or "📅 Kaos Saati"
  passed: boolean;
  stars: number;
  remaining: number;
  passLimit: number;
  score: number;
  bestCombo: number;
  slogan: string;
}

export type ShareOutcome = 'shared' | 'downloaded' | 'cancelled';

const WIDTH = 1080;
const HEIGHT = 1350;

function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, startSize: number, maxWidth: number): number {
  let size = startSize;
  ctx.font = `${weight} ${size}px Orbitron, Arial, sans-serif`;
  while (size > 12 && ctx.measureText(text).width > maxWidth) {
    size -= 2;
    ctx.font = `${weight} ${size}px Orbitron, Arial, sans-serif`;
  }
  return size;
}

function drawCard(canvas: HTMLCanvasElement, data: ResultCardData): void {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.clearRect(0, 0, WIDTH, HEIGHT);

  const gradient = ctx.createLinearGradient(0, 0, WIDTH * 0.4, HEIGHT);
  gradient.addColorStop(0, '#0d1124');
  gradient.addColorStop(0.55, '#14204a');
  gradient.addColorStop(1, '#0b2f3f');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);

  // Decorative rings echoing the in-game board palette.
  ctx.strokeStyle = 'rgba(126,249,228,0.16)';
  ctx.lineWidth = 3;
  for (const radius of [240, 360, 480]) {
    ctx.beginPath();
    ctx.arc(WIDTH / 2, HEIGHT * 0.36, radius, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = 'rgba(255,209,102,0.07)';
  ctx.beginPath();
  ctx.arc(WIDTH * 0.85, HEIGHT * 0.08, 220, 0, Math.PI * 2);
  ctx.fill();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  fitFont(ctx, 'SOLO TEST', 900, 118, WIDTH - 160);
  ctx.fillStyle = '#ffd166';
  ctx.fillText('SOLO TEST', WIDTH / 2, 150);

  fitFont(ctx, t('share.subtitle'), 700, 44, WIDTH - 200);
  ctx.fillStyle = '#7ef9e4';
  ctx.fillText(t('share.subtitle'), WIDTH / 2, 232);

  const banner = data.passed ? t('share.won') : t('share.retry');
  fitFont(ctx, banner, 900, 84, WIDTH - 180);
  ctx.fillStyle = data.passed ? '#7cf57c' : '#9fe8ff';
  ctx.fillText(banner, WIDTH / 2, 360);

  const stars = '★'.repeat(Math.max(0, Math.min(3, data.stars))) + '☆'.repeat(3 - Math.max(0, Math.min(3, data.stars)));
  fitFont(ctx, stars, 900, 170, WIDTH - 200);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(stars, WIDTH / 2, 540);

  fitFont(ctx, data.modeLabel, 700, 62, WIDTH - 200);
  ctx.fillStyle = '#f4f7ff';
  ctx.fillText(data.modeLabel, WIDTH / 2, 690);

  const detail = t('share.detail', { remaining: data.remaining, limit: data.passLimit, combo: data.bestCombo });
  fitFont(ctx, detail, 400, 46, WIDTH - 180);
  ctx.fillStyle = '#aeb8d0';
  ctx.fillText(detail, WIDTH / 2, 775);

  const scoreText = t('share.points', { score: formatNumber(data.score) });
  fitFont(ctx, scoreText, 900, 96, WIDTH - 200);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(scoreText, WIDTH / 2, 915);

  ctx.font = 'italic 400 40px Arial, sans-serif';
  ctx.fillStyle = '#9fb0d0';
  const slogan = data.slogan.length > 84 ? `${data.slogan.slice(0, 81)}…` : data.slogan;
  ctx.fillText(`“${slogan}”`, WIDTH / 2, 1030);

  fitFont(ctx, data.playerName, 700, 54, WIDTH - 220);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(data.playerName, WIDTH / 2, 1160);

  ctx.font = '400 34px Arial, sans-serif';
  ctx.fillStyle = 'rgba(174,184,208,0.85)';
  ctx.fillText(t('share.footer'), WIDTH / 2, HEIGHT - 70);
}

/** Render the card and return the PNG blob. */
export async function createResultCardBlob(data: ResultCardData): Promise<Blob> {
  // Wait for webfonts so Turkish glyphs render with the intended typeface;
  // Arial fallback covers any font that still fails to load.
  try {
    await document.fonts.ready;
  } catch {
    // Font readiness is best-effort.
  }
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  drawCard(canvas, data);
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error(t('share.error')));
    }, 'image/png');
  });
}

function downloadBlob(blob: Blob): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'solo-test-sonuc.png';
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Share the card via Web Share when possible; otherwise download it. */
export async function shareResultCard(data: ResultCardData): Promise<ShareOutcome> {
  const blob = await createResultCardBlob(data);
  const nav = navigator as Navigator & {
    canShare?: (data: { files?: File[] }) => boolean;
  };
  const file = typeof File !== 'undefined' ? new File([blob], 'solo-test-sonuc.png', { type: 'image/png' }) : null;
  if (file && typeof nav.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }))) {
    try {
      await nav.share({
        files: [file],
        title: t('share.title'),
        text: t('share.text', { mode: data.modeLabel, score: formatNumber(data.score), remaining: data.remaining }),
      });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
      // Fall through to download on share failures.
    }
  }
  downloadBlob(blob);
  return 'downloaded';
}
