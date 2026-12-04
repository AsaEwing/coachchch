// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import zhTW from './locales/zh-TW.json';
import en from './locales/en.json';

export type MessageKey = keyof typeof zhTW;
export type Locale = 'zh-TW' | 'en';

export const DEFAULT_LOCALE: Locale = 'zh-TW';

export const dictionaries: Record<Locale, Partial<Record<MessageKey, string>>> = {
  'zh-TW': zhTW,
  en,
};

/** Pick a supported locale from a BCP 47 language list; falls back to zh-TW. */
export function detectLocale(languages: readonly string[]): Locale {
  for (const lang of languages) {
    const lower = lang.toLowerCase();
    if (lower.startsWith('zh')) return 'zh-TW';
    if (lower.startsWith('en')) return 'en';
  }
  return DEFAULT_LOCALE;
}

/** Look up a message; missing keys fall back to zh-TW, then to the key itself. */
export function translate(locale: Locale, key: MessageKey): string {
  return dictionaries[locale][key] ?? dictionaries[DEFAULT_LOCALE][key] ?? key;
}
