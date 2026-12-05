// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import zhTW from './locales/zh-TW.json';
import en from './locales/en.json';
import { detectLocale, translate } from './dictionary';

describe('locales', () => {
  it('en has exactly the same keys as zh-TW', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(zhTW).sort());
  });

  it('has no empty or whitespace-only strings in either locale', () => {
    for (const [key, value] of Object.entries(zhTW)) {
      expect(value.trim(), `zh-TW.${key}`).not.toBe('');
    }
    for (const [key, value] of Object.entries(en)) {
      expect(value.trim(), `en.${key}`).not.toBe('');
    }
  });
});

describe('detectLocale', () => {
  it('maps zh variants to zh-TW', () => {
    expect(detectLocale(['zh-Hant-TW'])).toBe('zh-TW');
    expect(detectLocale(['zh-CN'])).toBe('zh-TW');
  });
  it('maps en variants to en', () => {
    expect(detectLocale(['en-US', 'zh-TW'])).toBe('en');
  });
  it('maps non-zh or empty language lists to en', () => {
    expect(detectLocale(['ja-JP'])).toBe('en');
    expect(detectLocale([])).toBe('en');
  });
});

describe('translate', () => {
  it('returns the message for the locale', () => {
    expect(translate('en', 'footer.sourceCode')).toBe('Source code');
    expect(translate('zh-TW', 'footer.sourceCode')).toBe('原始碼');
  });
  it('fills placeholders and leaves unknown ones', () => {
    expect(translate('en', 'program.week', { n: 3 })).toBe('Week 3');
    expect(translate('en', 'program.week', { x: 1 })).toBe('Week {n}');
  });
});
