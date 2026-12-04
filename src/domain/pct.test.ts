// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import type { EquipmentProfile } from './schema/equipment';
import { pctToLoad } from './pct';
import { T0 } from './test-fixtures';

const lbDumbbell: EquipmentProfile = {
  id: 'builtin:lb_dumbbell',
  createdAt: T0,
  updatedAt: T0,
  name: 'lb',
  unit: 'lb',
  mode: 'step',
  min: 5,
  max: 120,
  step: 5,
};

describe('pctToLoad', () => {
  it('returns null without a 1RM', () => {
    expect(pctToLoad(null, 75, lbDumbbell, 'floor')).toBeNull();
  });

  it('converts to the equipment unit then snaps', () => {
    // 40 kg × 75% = 30 kg ≈ 66.14 lb → 65 lb (floor) / 65 lb (nearest)
    expect(pctToLoad(40, 75, lbDumbbell, 'floor')).toEqual({
      value: 65,
      unit: 'lb',
      clamped: false,
    });
    // 40 kg × 80% = 32 kg ≈ 70.55 lb → 70 floor, 70 nearest; 33 kg ≈ 72.75 lb → 75 nearest
    expect(pctToLoad(41.25, 80, lbDumbbell, 'nearest')?.value).toBe(75);
  });
});
