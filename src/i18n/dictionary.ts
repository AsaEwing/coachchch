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

/** Pick a supported locale from a BCP 47 language list: zh* → zh-TW, everything else → en. */
export function detectLocale(languages: readonly string[]): Locale {
  const first = languages[0]?.toLowerCase() ?? '';
  return first.startsWith('zh') ? 'zh-TW' : 'en';
}

export type Params = Record<string, string | number>;

/** Look up a message and fill {placeholders}; missing keys fall back to zh-TW, then to the key. */
export function translate(locale: Locale, key: MessageKey, params?: Params): string {
  const text = dictionaries[locale][key] ?? dictionaries[DEFAULT_LOCALE][key] ?? key;
  if (!params) return text;
  return text.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
