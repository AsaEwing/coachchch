// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { convert, fromKg, LB_TO_KG, toKg } from './units';

describe('units', () => {
  it('converts lb to kg with the exact international factor', () => {
    expect(LB_TO_KG).toBe(0.45359237);
    expect(toKg({ value: 50, unit: 'lb' })).toBeCloseTo(22.68, 2);
    expect(toKg({ value: 100, unit: 'kg' })).toBe(100);
  });

  it('converts kg back to either unit', () => {
    expect(fromKg(100, 'kg')).toBe(100);
    expect(fromKg(LB_TO_KG * 45, 'lb')).toBeCloseTo(45, 10);
  });

  it('returns a new value and never mutates the input', () => {
    const original = { value: 50, unit: 'lb' as const };
    const kg = convert(original, 'kg');
    expect(kg.unit).toBe('kg');
    expect(kg.value).toBeCloseTo(22.6796, 4);
    expect(original).toEqual({ value: 50, unit: 'lb' });
  });
});
