// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  availableWeights,
  BUILTIN_EQUIPMENT_PROFILES,
  resolveProfileId,
  snapLoad,
  traineeOverrideFor,
} from './equipment';
import type { EquipmentProfile } from './schema/equipment';
import { makeTrainee, T0 } from './test-fixtures';

const base = { id: 'builtin:test', createdAt: T0, updatedAt: T0, name: 'test' };
const dumbbells: EquipmentProfile = { ...base, unit: 'lb', mode: 'step', min: 5, max: 25, step: 5 };
const machine: EquipmentProfile = { ...base, unit: 'lb', mode: 'list', list: [30, 10, 20, 20] };
const barbell: EquipmentProfile = {
  ...base,
  unit: 'kg',
  mode: 'plates',
  bar: 20,
  plates: [
    { weight: 20, pairs: 2 },
    { weight: 2.5, pairs: 1 },
  ],
};

describe('availableWeights', () => {
  it('step mode', () => {
    expect(availableWeights(dumbbells)).toEqual([5, 10, 15, 20, 25]);
  });

  it('step mode avoids floating point drift', () => {
    const p: EquipmentProfile = { ...base, unit: 'kg', mode: 'step', min: 0, max: 0.3, step: 0.1 };
    expect(availableWeights(p)).toEqual([0, 0.1, 0.2, 0.3]);
  });

  it('list mode sorts and dedupes', () => {
    expect(availableWeights(machine)).toEqual([10, 20, 30]);
  });

  it('plates mode is limited by the number of pairs', () => {
    expect(availableWeights(barbell)).toEqual([20, 25, 60, 65, 100, 105]);
  });

  it('plates mode with no plates is just the bar', () => {
    expect(availableWeights({ ...barbell, plates: [] })).toEqual([20]);
  });
});

describe('snapLoad', () => {
  it('floor picks the closest weight not above the target', () => {
    expect(snapLoad(17, dumbbells, 'floor')).toEqual({ value: 15, unit: 'lb', clamped: false });
    expect(snapLoad(20, dumbbells, 'floor')).toEqual({ value: 20, unit: 'lb', clamped: false });
  });

  it('nearest picks the closest weight, ties going lower', () => {
    expect(snapLoad(18, dumbbells, 'nearest').value).toBe(20);
    expect(snapLoad(17.5, dumbbells, 'nearest').value).toBe(15);
  });

  it('clamps targets outside the range', () => {
    expect(snapLoad(2, dumbbells, 'floor')).toEqual({ value: 5, unit: 'lb', clamped: true });
    expect(snapLoad(99, dumbbells, 'nearest')).toEqual({ value: 25, unit: 'lb', clamped: true });
  });
});

describe('profile resolution', () => {
  it('later sources win', () => {
    expect(resolveProfileId({})).toBeNull();
    expect(resolveProfileId({ exerciseDefault: 'a' })).toBe('a');
    expect(resolveProfileId({ exerciseDefault: 'a', traineeOverride: 'b' })).toBe('b');
    expect(
      resolveProfileId({ exerciseDefault: 'a', traineeOverride: 'b', slotOverride: 'c' }),
    ).toBe('c');
    expect(resolveProfileId({ exerciseDefault: 'a', slotOverride: null, runtime: 'd' })).toBe('d');
  });

  it('finds a trainee override for an exercise', () => {
    const t = makeTrainee({
      equipmentOverrides: [
        { exerciseId: 'db_bench_press', equipmentProfileId: 'builtin:lb_dumbbell' },
      ],
    });
    expect(traineeOverrideFor(t, 'db_bench_press')).toBe('builtin:lb_dumbbell');
    expect(traineeOverrideFor(t, 'bb_back_squat')).toBeNull();
  });
});

describe('built-in profiles', () => {
  it('are valid and cover the five defaults', () => {
    expect(BUILTIN_EQUIPMENT_PROFILES.map((p) => p.id)).toEqual([
      'builtin:kg_barbell',
      'builtin:lb_barbell',
      'builtin:kg_dumbbell',
      'builtin:lb_dumbbell',
      'builtin:machine',
    ]);
  });

  it('kg barbell moves in 2.5 kg steps', () => {
    const kg = BUILTIN_EQUIPMENT_PROFILES[0] as EquipmentProfile;
    const w = availableWeights(kg);
    expect(w.slice(0, 5)).toEqual([20, 22.5, 25, 27.5, 30]);
    expect(w).toContain(197.5);
  });
});
