// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { addDays, daysBetween } from './dates';

describe('dates', () => {
  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-12-04', -42)).toBe('2026-10-23');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('measures days between instants', () => {
    expect(daysBetween('2026-01-01T00:00:00Z', new Date('2026-01-11T00:00:00Z'))).toBe(10);
  });
});
