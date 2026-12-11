/**
 * Player settings and the local-data inventory.
 *
 * DATA_STORAGE_KEYS is the single source of truth for export/import/reset,
 * so the privacy controls in the settings screen can never drift from the
 * stores that actually persist data.
 */

export const DATA_STORAGE_KEYS = [
  'solo-test-progress-v1',
  'solo-test-economy-v1',
  'solo-test-daily-v1',
  'solo-test-profile-v1',
  'solo-test-leaderboard-v1',
  'solo-test-stats-v1',
  'solo-test-achievements-v1',
  'solo-test-analytics-v1',
  'solo-test-sound-v1',
  'solo-test-haptics-v1',
  'solo-test-music-v1',
  'solo-test-music-style-v1',
  'solo-test-locale-v1',
  'solo-test-joker-seen-v1',
  'solo-test-missions-v1',
  'solo-test-hint-v1',
  'solo-test-onboarding-v1',
  'solo-test-theme-v1',
  'solo-test-reminder-v1',
] as const;

export const ONBOARDING_KEY = 'solo-test-onboarding-v1';

export function isOnboardingSeen(): boolean {
  try {
    return localStorage.getItem(ONBOARDING_KEY) === 'seen';
  } catch {
    return true; // Without storage there is nothing to remember anyway.
  }
}

export function markOnboardingSeen(): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, 'seen');
  } catch {
    // A lost preference must never break the game.
  }
}

const HAPTICS_KEY = 'solo-test-haptics-v1';

export function isHapticsEnabled(): boolean {
  try {
    return localStorage.getItem(HAPTICS_KEY) !== 'off';
  } catch {
    return true;
  }
}

export function setHapticsEnabled(value: boolean): void {
  try {
    localStorage.setItem(HAPTICS_KEY, value ? 'on' : 'off');
  } catch {
    // A lost preference must never break the game.
  }
}

export type BoardThemeId = 'neon' | 'marble' | 'wood';

export const BOARD_THEMES: BoardThemeId[] = ['neon', 'marble', 'wood'];

const THEME_KEY = 'solo-test-theme-v1';
let boardThemeMemory: BoardThemeId | null = null;

export function isBoardTheme(value: unknown): value is BoardThemeId {
  return value === 'neon' || value === 'marble' || value === 'wood';
}

export function getBoardTheme(): BoardThemeId {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (isBoardTheme(stored)) return stored;
  } catch {
    // Fall through to the in-memory value (Node/unit tests, blocked storage).
  }
  return boardThemeMemory ?? 'neon';
}

export function setBoardTheme(theme: BoardThemeId): void {
  boardThemeMemory = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // A lost preference must never break the game.
  }
}

export function nextBoardTheme(theme: BoardThemeId): BoardThemeId {
  return BOARD_THEMES[(BOARD_THEMES.indexOf(theme) + 1) % BOARD_THEMES.length];
}

const REMINDER_KEY = 'solo-test-reminder-v1';
let reminderMemory: boolean | null = null;

export function isReminderEnabled(): boolean {
  try {
    return localStorage.getItem(REMINDER_KEY) === 'on';
  } catch {
    return reminderMemory ?? false;
  }
}

export function setReminderEnabled(value: boolean): void {
  reminderMemory = value;
  try {
    localStorage.setItem(REMINDER_KEY, value ? 'on' : 'off');
  } catch {
    // A lost preference must never break the game.
  }
}
