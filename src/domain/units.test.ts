// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { convert, fromKg, LB_TO_KG, MI_TO_M, paceSecPer, toKg, toMeters } from './units';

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

describe('distance', () => {
  it('converts to meters', () => {
    expect(toMeters({ value: 400, unit: 'm' })).toBe(400);
    expect(toMeters({ value: 5, unit: 'km' })).toBe(5000);
    expect(toMeters({ value: 1, unit: 'mi' })).toBe(MI_TO_M);
  });

  it('computes pace per km or per mile', () => {
    // 5 km in 28:10 → 5:38 per km
    expect(paceSecPer(1690, { value: 5, unit: 'km' }, 'km')).toBe(338);
    expect(paceSecPer(600, { value: 1, unit: 'mi' }, 'mi')).toBeCloseTo(600, 10);
    expect(paceSecPer(600, { value: 0, unit: 'km' }, 'km')).toBeNull();
  });
});
