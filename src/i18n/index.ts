/**
 * Minimal i18n runtime: TR (default) + EN dictionaries, persisted locale.
 *
 * Strings live in `locales/{tr,en}/*.ts` fragments merged here. `t(key)`
 * resolves in the current locale, falling back to the other locale and
 * finally to the key itself (a missing key is visible in QA, never a crash).
 * Interpolation uses `{name}` placeholders: `t('hud.pegs', { n: 5 })`.
 * The dictionaries are exported for a parity unit test (same keys, no
 * empty values in both locales).
 */

import { trCommon } from './locales/tr/common';
import { trLevels } from './locales/tr/levels';
import { trDaily } from './locales/tr/daily';
import { trChaos } from './locales/tr/chaos';
import { trJokers } from './locales/tr/jokers';
import { trMissions } from './locales/tr/missions';
import { trScene } from './locales/tr/scene';
import { trHint } from './locales/tr/hint';
import { enCommon } from './locales/en/common';
import { enLevels } from './locales/en/levels';
import { enDaily } from './locales/en/daily';
import { enChaos } from './locales/en/chaos';
import { enJokers } from './locales/en/jokers';
import { enMissions } from './locales/en/missions';
import { enScene } from './locales/en/scene';
import { enHint } from './locales/en/hint';

export type Locale = 'tr' | 'en';

export const LOCALE_STORAGE_KEY = 'solo-test-locale-v1';

export const DICTIONARIES: Record<Locale, Record<string, string>> = {
  tr: { ...trCommon, ...trLevels, ...trDaily, ...trChaos, ...trJokers, ...trMissions, ...trScene, ...trHint },
  en: { ...enCommon, ...enLevels, ...enDaily, ...enChaos, ...enJokers, ...enMissions, ...enScene, ...enHint },
};

function detectLocale(): Locale {
  try {
    const stored = localStorage.getItem(LOCALE_STORAGE_KEY);
    if (stored === 'tr' || stored === 'en') return stored;
  } catch {
    // Storage unavailable: fall through to browser language.
  }
  try {
    if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('en')) return 'en';
  } catch {
    // Keep the Turkish default.
  }
  return 'tr';
}

let currentLocale: Locale = detectLocale();

export function getLocale(): Locale {
  return currentLocale;
}

export function setLocale(locale: Locale): void {
  currentLocale = locale;
  try {
    localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // A lost preference must never break the game.
  }
  try {
    document.documentElement.lang = locale;
  } catch {
    // DOM may not exist (unit tests in Node).
  }
}

export type TranslationParams = Record<string, string | number>;

export function t(key: string, params?: TranslationParams): string {
  let text = DICTIONARIES[currentLocale][key] ?? DICTIONARIES.tr[key] ?? key;
  if (params) {
    for (const [name, value] of Object.entries(params)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}

/** Locale-aware number formatting (e.g. 12.400 vs 12,400). */
export function formatNumber(value: number): string {
  return Math.max(0, Math.floor(value)).toLocaleString(currentLocale === 'tr' ? 'tr-TR' : 'en-US');
}
