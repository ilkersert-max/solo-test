/**
 * Tiny synthesized sound effects (WebAudio, no assets).
 *
 * Sounds are generated with oscillators so the bundle stays small and no
 * audio files need to be shipped. The AudioContext is created lazily on the
 * first user gesture; before that every call is a silent no-op, which keeps
 * automated checks and page loads free of console warnings.
 */

const STORAGE_KEY = 'solo-test-sound-v1';
const MUSIC_STORAGE_KEY = 'solo-test-music-v1';
const MUSIC_STYLE_KEY = 'solo-test-music-style-v1';

/** Player-chosen music style; `auto` follows the current chapter. */
export type MusicStyle = 'auto' | 'calm' | 'balanced' | 'exciting';
/** The concrete mood actually playing right now. */
export type MusicMood = 'calm' | 'balanced' | 'exciting';

let enabled = (() => {
  try {
    return localStorage.getItem(STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
})();

let musicEnabled = (() => {
  try {
    return localStorage.getItem(MUSIC_STORAGE_KEY) !== 'off';
  } catch {
    return true;
  }
})();

let musicStyle: MusicStyle = (() => {
  try {
    const raw = localStorage.getItem(MUSIC_STYLE_KEY);
    return raw === 'calm' || raw === 'balanced' || raw === 'exciting' ? raw : 'auto';
  } catch {
    return 'auto';
  }
})();

let musicMood: MusicMood = musicStyle === 'auto' ? 'calm' : musicStyle;

export function getMusicStyle(): MusicStyle {
  return musicStyle;
}

export function getMusicMood(): MusicMood {
  return musicMood;
}

export function setMusicStyle(value: MusicStyle): void {
  musicStyle = value;
  try {
    localStorage.setItem(MUSIC_STYLE_KEY, value);
  } catch {
    // Storage failure only loses the preference.
  }
  if (value !== 'auto') musicMood = value;
  restartMusicLoop();
}

/** Scene hook: in `auto` style the chapter decides the mood. */
export function setMusicMood(mood: MusicMood): void {
  if (musicStyle !== 'auto' || mood === musicMood) return;
  musicMood = mood;
  restartMusicLoop();
}

let context: AudioContext | null = null;

export function isSoundEnabled(): boolean {
  return enabled;
}

export function setSoundEnabled(value: boolean): void {
  enabled = value;
  try {
    localStorage.setItem(STORAGE_KEY, value ? 'on' : 'off');
  } catch {
    // Storage failure only loses the preference; playback still works in-memory.
  }
  // SFX and music share one context but have separate switches; muting SFX
  // must not suspend the music, so tone() checks the flag instead.
}

export function isMusicEnabled(): boolean {
  return musicEnabled;
}

export function setMusicEnabled(value: boolean): void {
  musicEnabled = value;
  try {
    localStorage.setItem(MUSIC_STORAGE_KEY, value ? 'on' : 'off');
  } catch {
    // Storage failure only loses the preference.
  }
  if (value) startMusic();
  else stopMusic();
}

function ensureContext(forMusic = false): AudioContext | null {
  if (forMusic ? !musicEnabled : !enabled) return null;
  try {
    if (typeof window === 'undefined') return null;
    const hasGesture = !('userActivation' in navigator) || navigator.userActivation.hasBeenActive;
    if (!hasGesture) return null;
    if (!context) {
      const Ctor =
        window.AudioContext ??
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    }
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
    return context.state === 'closed' ? null : context;
  } catch {
    return null;
  }
}

function tone(
  frequency: number,
  duration = 0.12,
  type: OscillatorType = 'sine',
  volume = 0.12,
  delay = 0,
  slideTo?: number
): void {
  const ctx = ensureContext();
  if (!ctx) return;
  try {
    const start = ctx.currentTime + delay;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(frequency, start);
    if (slideTo) oscillator.frequency.exponentialRampToValueAtTime(slideTo, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    oscillator.connect(gain).connect(ctx.destination);
    oscillator.start(start);
    oscillator.stop(start + duration + 0.02);
  } catch {
    // Audio is best-effort feedback; never let it break gameplay.
  }
}

/* ------------------------------------------------------------------ */
/* Procedural ambient music: slow pad chords + occasional soft plucks. */
/* ------------------------------------------------------------------ */

interface MoodSpec {
  barMs: number;
  chords: number[][];
  /** Master gain while this mood plays (0..1). */
  level: number;
  padGain: number;
  padAttackS: number;
  /** Pentatonic pluck probability per bar (0 disables). */
  pluckChance: number;
  /** Gentle arpeggio over chord tones (balanced only). */
  arpeggio: boolean;
  /** Driving bass pulses + eighth-note arpeggio (exciting only). */
  driving: boolean;
}

const MUSIC_MOODS: Record<MusicMood, MoodSpec> = {
  calm: {
    barMs: 5400,
    chords: [
      [261.63, 329.63, 392.0, 493.88], // Cmaj7
      [220.0, 261.63, 329.63, 392.0], // Am7
      [174.61, 220.0, 261.63, 329.63], // Fmaj7
      [196.0, 246.94, 293.66, 329.63], // G6
    ],
    level: 0.045,
    padGain: 0.1,
    padAttackS: 1.8,
    pluckChance: 0.65,
    arpeggio: false,
    driving: false,
  },
  balanced: {
    barMs: 4000,
    chords: [
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [261.63, 329.63, 392.0], // C
      [196.0, 246.94, 293.66], // G
    ],
    level: 0.055,
    padGain: 0.13,
    padAttackS: 1.2,
    pluckChance: 0.3,
    arpeggio: true,
    driving: false,
  },
  exciting: {
    barMs: 2150,
    chords: [
      [220.0, 261.63, 329.63], // Am
      [220.0, 261.63, 329.63], // Am
      [174.61, 220.0, 261.63], // F
      [196.0, 246.94, 293.66], // G
    ],
    level: 0.07,
    padGain: 0.09,
    padAttackS: 0.25,
    pluckChance: 0,
    arpeggio: false,
    driving: true,
  },
};

const MUSIC_MELODY = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

let musicGain: GainNode | null = null;
let musicTimer: number | null = null;
let musicPlaying = false;
let musicBarIndex = 0;

export function isMusicPlaying(): boolean {
  return musicPlaying;
}

function musicNote(
  ctx: AudioContext,
  frequency: number,
  start: number,
  durationS: number,
  type: OscillatorType,
  peak: number,
  attackS: number
): void {
  if (!musicGain) return;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(Math.max(peak, 0.0002), start + attackS);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + durationS);
  osc.connect(gain).connect(musicGain);
  osc.start(start);
  osc.stop(start + durationS + 0.05);
}

/** Play one bar in the current mood; returns the bar length in ms. */
function playMusicBar(): number {
  const spec = MUSIC_MOODS[musicMood];
  const ctx = ensureContext(true);
  if (!ctx || !musicGain) return spec.barMs;
  try {
    const start = ctx.currentTime + 0.06;
    const barS = spec.barMs / 1000;
    const chord = spec.chords[musicBarIndex % spec.chords.length];
    musicBarIndex++;

    // Pad chord.
    for (const frequency of chord) {
      musicNote(ctx, frequency, start, barS + 1.1, 'triangle', spec.padGain, spec.padAttackS);
    }

    if (spec.arpeggio) {
      const tones = [...chord, chord[0] * 2];
      tones.forEach((frequency, i) => {
        musicNote(ctx, frequency, start + i * (barS / 4), 0.95, 'sine', 0.055, 0.03);
      });
    }

    if (spec.driving) {
      const beatS = barS / 4;
      for (let beat = 0; beat < 4; beat++) {
        musicNote(ctx, chord[0] / 2, start + beat * beatS, beatS * 0.85, 'triangle', 0.2, 0.01);
      }
      const pattern = [0, 1, 2, 1, 0, 1, 2, 1];
      pattern.forEach((toneIndex, step) => {
        musicNote(ctx, chord[toneIndex] * 2, start + step * (barS / 8), 0.3, 'triangle', 0.05, 0.008);
      });
    }

    // Sparse pentatonic plucks keep the long bars from feeling static.
    if (spec.pluckChance > 0 && Math.random() < spec.pluckChance) {
      const count = Math.random() < 0.35 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const frequency = MUSIC_MELODY[Math.floor(Math.random() * MUSIC_MELODY.length)];
        musicNote(ctx, frequency, start + 0.6 + Math.random() * (barS - 1.2), 1.4, 'sine', 0.075, 0.03);
      }
    }
  } catch {
    // Music is best-effort ambience; never break gameplay for it.
  }
  return spec.barMs;
}

function scheduleMusicBar(): void {
  if (!musicPlaying) return;
  const barMs = playMusicBar();
  musicTimer = window.setTimeout(scheduleMusicBar, barMs);
}

function restartMusicLoop(): void {
  if (!musicPlaying) return;
  if (musicTimer !== null) {
    window.clearTimeout(musicTimer);
    musicTimer = null;
  }
  if (context && musicGain) {
    try {
      musicGain.gain.setTargetAtTime(MUSIC_MOODS[musicMood].level, context.currentTime, 0.4);
    } catch {
      // Already closed; the next bar will no-op safely.
    }
  }
  scheduleMusicBar();
}

/** Start the ambient loop if enabled. Safe to call on every gesture. */
export function startMusic(): void {
  if (!musicEnabled || musicPlaying) return;
  const ctx = ensureContext(true);
  if (!ctx) return; // No user gesture yet — retried on the next one.
  try {
    if (!musicGain) {
      musicGain = ctx.createGain();
      musicGain.gain.setValueAtTime(0.0001, ctx.currentTime);
      musicGain.connect(ctx.destination);
    }
    musicPlaying = true;
    musicGain.gain.cancelScheduledValues(ctx.currentTime);
    musicGain.gain.setTargetAtTime(MUSIC_MOODS[musicMood].level, ctx.currentTime, 0.6);
    scheduleMusicBar();
  } catch {
    musicPlaying = false;
    // Ignore: silent game is better than a broken one.
  }
}

export function stopMusic(): void {
  musicPlaying = false;
  if (musicTimer !== null) {
    window.clearTimeout(musicTimer);
    musicTimer = null;
  }
  if (context && musicGain) {
    try {
      musicGain.gain.setTargetAtTime(0.0001, context.currentTime, 0.15);
    } catch {
      // Already closed; nothing to fade.
    }
  }
}

const COMBO_STEPS = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26, 28];

export const sfx = {
  click(): void {
    tone(620, 0.06, 'triangle', 0.07);
  },
  select(): void {
    tone(520, 0.07, 'triangle', 0.09);
  },
  invalid(): void {
    tone(170, 0.14, 'square', 0.07, 0, 120);
  },
  capture(comboStreak = 1): void {
    const step = COMBO_STEPS[Math.min(COMBO_STEPS.length - 1, Math.max(0, comboStreak - 1))];
    const frequency = 523.25 * Math.pow(2, step / 12);
    tone(frequency, 0.11, 'sine', 0.13);
    tone(frequency * 2, 0.08, 'triangle', 0.05, 0.015);
  },
  joker(): void {
    tone(523.25, 0.1, 'triangle', 0.12);
    tone(659.25, 0.1, 'triangle', 0.12, 0.07);
    tone(783.99, 0.16, 'triangle', 0.12, 0.14);
  },
  chaosGood(): void {
    tone(440, 0.12, 'sine', 0.11);
    tone(659.25, 0.18, 'sine', 0.11, 0.09);
  },
  chaosBad(): void {
    tone(220, 0.2, 'sawtooth', 0.08, 0, 110);
    tone(146.83, 0.24, 'sawtooth', 0.07, 0.1, 98);
  },
  shield(): void {
    tone(880, 0.16, 'triangle', 0.12);
    tone(1318.5, 0.2, 'sine', 0.09, 0.04);
  },
  reverse(): void {
    tone(392, 0.1, 'triangle', 0.11, 0, 783.99);
    tone(783.99, 0.16, 'triangle', 0.11, 0.1, 1046.5);
  },
  undo(): void {
    tone(330, 0.12, 'sine', 0.09, 0, 220);
  },
  tick(): void {
    tone(740, 0.05, 'square', 0.05);
  },
  start(): void {
    tone(1046.5, 0.18, 'triangle', 0.13);
    tone(1568, 0.12, 'sine', 0.07, 0.05);
  },
  win(): void {
    tone(523.25, 0.12, 'triangle', 0.13);
    tone(659.25, 0.12, 'triangle', 0.13, 0.1);
    tone(783.99, 0.12, 'triangle', 0.13, 0.2);
    tone(1046.5, 0.3, 'triangle', 0.14, 0.3);
  },
  lose(): void {
    tone(392, 0.16, 'triangle', 0.11);
    tone(329.63, 0.16, 'triangle', 0.11, 0.14);
    tone(261.63, 0.3, 'triangle', 0.11, 0.28);
  },
};
