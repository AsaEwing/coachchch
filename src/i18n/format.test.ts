// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatShortDate,
  formatWeight,
} from './format';

describe('i18n Intl formatters', () => {
  it('formats YYYY-MM-DD dates in medium style without timezone day shift', () => {
    expect(formatDate('2026-12-02', 'zh-TW')).toBe('2026年12月2日');
    expect(formatDate('2026-12-02', 'en')).toBe('Dec 2, 2026');
    expect(formatDate('invalid', 'en')).toBe('invalid');
    expect(formatDate('2026-02-31', 'en')).toBe('2026-02-31');
  });

  it('formats compact month/day labels for charts and tables', () => {
    expect(formatShortDate('2026-12-02', 'zh-TW')).toMatch(/12.*2/);
    expect(formatShortDate('2026-12-02', 'en')).toMatch(/12.*2/);
    expect(formatShortDate('bad', 'zh-TW')).toBe('bad');
  });

  it('formats ISO date-time strings and preserves invalid input', () => {
    expect(formatDateTime('2026-12-02T12:30:00Z', 'en')).toContain('2026');
    expect(formatDateTime('not-a-date', 'en')).toBe('not-a-date');
  });

  it('formats numbers, weights and percentages via Intl.NumberFormat', () => {
    expect(formatNumber(1234.56, 'en', 1)).toBe('1,234.6');
    expect(formatNumber(1234.56, 'zh-TW', 1)).toBe('1,234.6');
    expect(formatWeight(100, 'kg', 'en')).toBe('100 kg');
    expect(formatWeight(112.5, 'lb', 'zh-TW')).toBe('112.5 lb');
    expect(formatPercent(85, 'en')).toBe('85%');
    expect(formatPercent(100, 'zh-TW')).toBe('100%');
  });
});
