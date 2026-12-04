// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { makeSession, makeSet, makeTrainee } from './test-fixtures';
import { toKg } from './units';
import { sessionVolume, setVolumeKg, type VolumeExerciseInfo } from './volume';

const kg = (value: number) => ({ value, unit: 'kg' as const });
const lb = (value: number) => ({ value, unit: 'lb' as const });

describe('setVolumeKg', () => {
  it('excludes incomplete, warmup, zero-rep, time, and distance sets', () => {
    expect(
      setVolumeKg(makeSet({ completed: false, actual: { reps: 10, load: kg(100), rpe: null } }), {
        loadType: 'load',
        bodyweightKg: 70,
      }),
    ).toEqual({ kg: 0, missingBodyweight: false });

    expect(
      setVolumeKg(makeSet({ type: 'warmup', actual: { reps: 10, load: kg(60), rpe: null } }), {
        loadType: 'load',
        bodyweightKg: 70,
      }),
    ).toEqual({ kg: 0, missingBodyweight: false });

    expect(
      setVolumeKg(makeSet({ actual: { reps: 0, load: kg(100), rpe: null } }), {
        loadType: 'load',
        bodyweightKg: 70,
      }),
    ).toEqual({ kg: 0, missingBodyweight: false });

    expect(
      setVolumeKg(makeSet({ actual: { reps: null, load: null, rpe: null, durationSec: 60 } }), {
        loadType: 'time',
        bodyweightKg: 70,
      }),
    ).toEqual({ kg: 0, missingBodyweight: false });

    expect(
      setVolumeKg(
        makeSet({
          actual: { reps: 1, load: null, rpe: null, distance: { value: 5, unit: 'km' } },
        }),
        { loadType: 'distance', bodyweightKg: 70 },
      ),
    ).toEqual({ kg: 0, missingBodyweight: false });

    expect(
      setVolumeKg(makeSet({ actual: { reps: 8, load: null, rpe: null } }), {
        loadType: 'load',
        bodyweightKg: 70,
      }),
    ).toEqual({ kg: 0, missingBodyweight: false });
  });

  it('computes load, bodyweight (with factor & default 1.0), bw_plus, and assisted sets', () => {
    expect(
      setVolumeKg(makeSet({ actual: { reps: 5, load: kg(100), rpe: 8 } }), {
        loadType: 'load',
        bodyweightKg: null,
      }),
    ).toEqual({ kg: 500, missingBodyweight: false });

    // Push-up: 70 kg * 0.64 * 10 = 448 kg
    expect(
      setVolumeKg(makeSet({ actual: { reps: 10, load: null, rpe: null } }), {
        loadType: 'bodyweight',
        bodyweightKg: 70,
        bodyweightFactor: 0.64,
      }),
    ).toEqual({ kg: 448, missingBodyweight: false });

    // Default factor 1.0 (e.g. pull-up or custom bodyweight exercise)
    expect(
      setVolumeKg(makeSet({ actual: { reps: 8, load: null, rpe: null } }), {
        loadType: 'bodyweight',
        bodyweightKg: 70,
      }),
    ).toEqual({ kg: 560, missingBodyweight: false });

    // Weighted dip: (70 * 0.95 + 10) * 6 = 459 kg
    expect(
      setVolumeKg(makeSet({ actual: { reps: 6, load: kg(10), rpe: null } }), {
        loadType: 'bw_plus',
        bodyweightKg: 70,
        bodyweightFactor: 0.95,
      }),
    ).toEqual({ kg: 459, missingBodyweight: false });

    // Weighted bw_plus with null extra load behaves as 0 extra
    expect(
      setVolumeKg(makeSet({ actual: { reps: 5, load: null, rpe: null } }), {
        loadType: 'bw_plus',
        bodyweightKg: 70,
      }),
    ).toEqual({ kg: 350, missingBodyweight: false });

    // Assisted pull-up: (70 * 1.0 - 20) * 8 = 400 kg; clamped at 0 if assist > bodyweight
    expect(
      setVolumeKg(makeSet({ actual: { reps: 8, load: kg(20), rpe: null } }), {
        loadType: 'assisted',
        bodyweightKg: 70,
        bodyweightFactor: 1,
      }),
    ).toEqual({ kg: 400, missingBodyweight: false });

    expect(
      setVolumeKg(makeSet({ actual: { reps: 8, load: kg(100), rpe: null } }), {
        loadType: 'assisted',
        bodyweightKg: 70,
        bodyweightFactor: 1,
      }),
    ).toEqual({ kg: 0, missingBodyweight: false });
  });

  it('flags missingBodyweight when bodyweight is unavailable for bodyweight-based exercises', () => {
    expect(
      setVolumeKg(makeSet({ actual: { reps: 10, load: null, rpe: null } }), {
        loadType: 'bodyweight',
        bodyweightKg: null,
        bodyweightFactor: 0.64,
      }),
    ).toEqual({ kg: 0, missingBodyweight: true });
  });
});

describe('sessionVolume', () => {
  const catalog: Record<string, VolumeExerciseInfo> = {
    bb_back_squat: { loadType: 'load' },
    db_bench_press: { loadType: 'load' },
    bw_push_up: { loadType: 'bodyweight', bodyweightFactor: 0.64 },
    bw_plank: { loadType: 'time' },
  };

  it('converts mixed kg and lb sets into the display unit without mutating stored loads', () => {
    const trainee = makeTrainee({
      bodyMetrics: [{ date: '2026-11-01', bodyweight: kg(75) }],
    });
    const session = makeSession(trainee.id, '2026-12-01', [
      makeSet({ type: 'warmup', actual: { reps: 5, load: kg(60), rpe: null } }),
      makeSet({ actual: { reps: 5, load: kg(100), rpe: 8 } }), // 500 kg
    ]);
    session.entries.push({
      id: '01950000-0000-7000-8000-000000000099',
      slotId: null,
      exerciseId: 'db_bench_press',
      substitutedFrom: null,
      supersetGroup: null,
      equipmentProfileId: null,
      sets: [makeSet({ actual: { reps: 10, load: lb(50), rpe: null } })], // 500 lb = 226.796 kg
    });
    session.entries.push({
      id: '01950000-0000-7000-8000-000000000098',
      slotId: null,
      exerciseId: 'bw_push_up',
      substitutedFrom: null,
      supersetGroup: null,
      equipmentProfileId: null,
      sets: [makeSet({ actual: { reps: 10, load: null, rpe: null } })], // 75 * 0.64 * 10 = 480 kg
    });
    session.entries.push({
      id: '01950000-0000-7000-8000-000000000097',
      slotId: null,
      exerciseId: 'bw_plank',
      substitutedFrom: null,
      supersetGroup: null,
      equipmentProfileId: null,
      sets: [makeSet({ actual: { reps: null, load: null, rpe: null, durationSec: 60 } })],
    });

    const resKg = sessionVolume(session, {
      trainee,
      displayUnit: 'kg',
      exercise: (id) => catalog[id],
    });
    const expectedKg = 500 + toKg(lb(50)) * 10 + 480;
    expect(resKg).toEqual({
      value: Math.round(expectedKg),
      unit: 'kg',
      missingBodyweightForBw: false,
    });
    // Stored lb load remains untouched
    expect(session.entries[1]!.sets[0]!.actual.load).toEqual(lb(50));

    // Also supports lb displayUnit and falls back to 'load' for unknown exercise
    const resLb = sessionVolume(session, {
      trainee,
      displayUnit: 'lb',
      exercise: () => undefined,
    });
    expect(resLb.unit).toBe('lb');
    expect(resLb.value).toBeGreaterThan(1500);
  });

  it('prefers session bodyweight over trainee metric and reports missing bodyweight', () => {
    const trainee = makeTrainee({ bodyMetrics: [] });
    const session = makeSession(trainee.id, '2026-12-01', []);
    session.entries = [
      {
        id: '01950000-0000-7000-8000-000000000096',
        slotId: null,
        exerciseId: 'bw_push_up',
        substitutedFrom: null,
        supersetGroup: null,
        equipmentProfileId: null,
        sets: [makeSet({ actual: { reps: 10, load: null, rpe: null } })],
      },
    ];

    const missing = sessionVolume(session, {
      trainee,
      displayUnit: 'kg',
      exercise: (id) => catalog[id],
    });
    expect(missing).toEqual({ value: 0, unit: 'kg', missingBodyweightForBw: true });

    const withSessionBw = sessionVolume(
      { ...session, bodyweight: kg(80) },
      { trainee, displayUnit: 'kg', exercise: (id) => catalog[id] },
    );
    expect(withSessionBw).toEqual({ value: 512, unit: 'kg', missingBodyweightForBw: false });
  });
});
