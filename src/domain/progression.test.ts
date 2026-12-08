// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { BUILTIN_EQUIPMENT_PROFILES } from './equipment';
import { applyProgressionToEntry, isEligiblePlannedSet, suggestProgression } from './progression';
import type { PlannedSet, SetType } from './schema/program';
import type { LoggedSet, Session, SessionEntry } from './schema/session';
import { makeSession, makeSet, makeTrainee } from './test-fixtures';
import type { Weight } from './units';

function planned(overrides: {
  id?: string;
  type?: SetType;
  reps?: { min: number; max: number } | null;
  load?: Weight | null;
  pct1RM?: number | null;
  durationSec?: number | null;
  distance?: { value: number; unit: 'm' | 'km' } | null;
}): PlannedSet {
  return {
    id: overrides.id ?? 'p1',
    index: 1,
    type: overrides.type ?? 'working',
    target: {
      reps: overrides.reps === undefined ? { min: 8, max: 12 } : overrides.reps,
      load: overrides.load === undefined ? { value: 60, unit: 'kg' } : overrides.load,
      pct1RM: overrides.pct1RM ?? null,
      rpe: null,
      rir: null,
      restSec: 90,
      ...(overrides.durationSec !== undefined ? { durationSec: overrides.durationSec } : {}),
      ...(overrides.distance !== undefined ? { distance: overrides.distance } : {}),
      note: '',
    },
  };
}

function threeWorkingPlanned(
  load: Weight = { value: 60, unit: 'kg' },
  reps: { min: number; max: number } = { min: 8, max: 12 },
): PlannedSet[] {
  return [
    planned({ id: 'p1', load, reps }),
    planned({ id: 'p2', load, reps }),
    planned({ id: 'p3', load, reps }),
  ];
}

function logged(over: {
  id?: string;
  plannedSetId?: string | null;
  type?: SetType;
  completed?: boolean;
  reps?: number | null;
  load?: Weight | null;
}): LoggedSet {
  return makeSet({
    ...(over.id !== undefined ? { id: over.id } : {}),
    ...(over.plannedSetId !== undefined ? { plannedSetId: over.plannedSetId } : {}),
    ...(over.type !== undefined ? { type: over.type } : {}),
    ...(over.completed !== undefined ? { completed: over.completed } : {}),
    actual: {
      reps: over.reps === undefined ? 10 : over.reps,
      load: over.load === undefined ? { value: 60, unit: 'kg' } : over.load,
      rpe: null,
    },
  });
}

function sessionWith(
  traineeId: string,
  date: string,
  sets: LoggedSet[],
  opts: {
    id?: string;
    startedAt?: string | null;
    deletedAt?: string | null;
    exerciseId?: string;
  } = {},
): Session {
  return makeSession(
    traineeId,
    date,
    sets,
    {
      ...(opts.id ? { id: opts.id } : {}),
      startedAt: opts.startedAt === undefined ? `${date}T10:00:00Z` : opts.startedAt,
      deletedAt: opts.deletedAt ?? null,
    },
    opts.exerciseId ?? 'bb_bench_press',
  );
}

describe('isEligiblePlannedSet', () => {
  it('accepts only working sets with reps range + explicit load and excludes warmup/drop/failure/pct1RM/time/distance', () => {
    expect(isEligiblePlannedSet(planned({}))).toBe(true);
    expect(isEligiblePlannedSet(planned({ type: 'warmup' }))).toBe(false);
    expect(isEligiblePlannedSet(planned({ type: 'drop' }))).toBe(false);
    expect(isEligiblePlannedSet(planned({ type: 'failure' }))).toBe(false);
    expect(isEligiblePlannedSet(planned({ reps: null }))).toBe(false);
    expect(isEligiblePlannedSet(planned({ load: null }))).toBe(false);
    expect(isEligiblePlannedSet(planned({ pct1RM: 80 }))).toBe(false);
    expect(isEligiblePlannedSet(planned({ durationSec: 60 }))).toBe(false);
    expect(isEligiblePlannedSet(planned({ distance: { value: 1, unit: 'km' } }))).toBe(false);
  });
});

describe('suggestProgression', () => {
  const trainee = makeTrainee({ nickname: '測試學員' });

  it('returns null when no planned sets are eligible, no history exists, or last working sets have no load', () => {
    expect(
      suggestProgression({
        plannedSets: [planned({ type: 'warmup' }), planned({ pct1RM: 75 })],
        history: [],
        trainee,
        exerciseId: 'bb_bench_press',
        before: '2026-08-20',
        profiles: BUILTIN_EQUIPMENT_PROFILES,
        displayUnit: 'kg',
      }),
    ).toBeNull();

    expect(
      suggestProgression({
        plannedSets: threeWorkingPlanned(),
        history: [
          sessionWith(trainee.id, '2026-08-25', [
            logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
          ]), // future date ignored
          sessionWith(
            trainee.id,
            '2026-08-10',
            [logged({ reps: 12, load: { value: 60, unit: 'kg' } })],
            {
              deletedAt: '2026-08-11T00:00:00Z',
            },
          ),
          sessionWith(trainee.id, '2026-08-12', [
            logged({ type: 'warmup', reps: 12, load: { value: 40, unit: 'kg' } }),
          ]),
        ],
        trainee,
        exerciseId: 'bb_bench_press',
        before: '2026-08-20',
        profiles: BUILTIN_EQUIPMENT_PROFILES,
        displayUnit: 'kg',
      }),
    ).toBeNull();

    // Last session completed working sets had null load
    expect(
      suggestProgression({
        plannedSets: threeWorkingPlanned(),
        history: [sessionWith(trainee.id, '2026-08-15', [logged({ reps: 12, load: null })])],
        trainee,
        exerciseId: 'bb_bench_press',
        before: '2026-08-20',
        profiles: BUILTIN_EQUIPMENT_PROFILES,
        displayUnit: 'kg',
      }),
    ).toBeNull();
  });

  it('Rule 1 (increase-load): bumps to next available equipment weight and resets reps to min when all sets hit max', () => {
    const prev = sessionWith(trainee.id, '2026-08-15', [
      logged({ type: 'warmup', reps: 5, load: { value: 40, unit: 'kg' } }),
      logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
      logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
      logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
    ]);
    const res = suggestProgression({
      plannedSets: [planned({ id: 'w0', type: 'warmup' }), ...threeWorkingPlanned()],
      history: [prev],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      exerciseDefaultProfileId: 'builtin:kg_barbell',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });

    expect(res).toEqual({
      kind: 'increase-load',
      load: { value: 62.5, unit: 'kg' },
      reps: [8, 8, 8],
      eligiblePlannedSetIds: ['p1', 'p2', 'p3'],
      previousLoad: { value: 60, unit: 'kg' },
      previousReps: [12, 12, 12],
      deltaDisplay: { value: 2.5, unit: 'kg' },
      reasonKey: 'progression.reason.increaseLoad',
      reasonParams: {
        sets: 3,
        maxReps: 12,
        nextLoad: '62.5',
        nextUnit: 'kg',
        minReps: 8,
        profileName: 'kg 槓鈴（2.5 進位）',
      },
    });
  });

  it('Rule 1 fallbacks: returns increase-reps capped at max with no-equipment or max-weight reason', () => {
    const prev = sessionWith(trainee.id, '2026-08-15', [
      logged({ reps: 12, load: { value: 50, unit: 'kg' } }),
      logged({ reps: 12, load: { value: 50, unit: 'kg' } }),
      logged({ reps: 12, load: { value: 50, unit: 'kg' } }),
    ]);

    // No equipment profile resolved
    const noEq = suggestProgression({
      plannedSets: threeWorkingPlanned({ value: 50, unit: 'kg' }),
      history: [prev],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      exerciseDefaultProfileId: null,
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });
    expect(noEq?.kind).toBe('increase-reps');
    expect(noEq?.fallbackReason).toBe('no-equipment');
    expect(noEq?.load).toEqual({ value: 50, unit: 'kg' });
    expect(noEq?.reps).toEqual([12, 12, 12]);
    expect(noEq?.reasonKey).toBe('progression.reason.noEquipment');

    // Already at max weight of kg_dumbbell (max = 50 kg)
    const maxW = suggestProgression({
      plannedSets: threeWorkingPlanned({ value: 50, unit: 'kg' }),
      history: [prev],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      slotProfileId: 'builtin:kg_dumbbell',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });
    expect(maxW?.kind).toBe('increase-reps');
    expect(maxW?.fallbackReason).toBe('max-weight');
    expect(maxW?.load).toEqual({ value: 50, unit: 'kg' });
    expect(maxW?.reps).toEqual([12, 12, 12]);
    expect(maxW?.reasonKey).toBe('progression.reason.maxWeight');
  });

  it('handles kg/lb mixed units without mutating raw weights and picks heaviest working load for next step', () => {
    // Plan in kg (60 kg), last session logged in lb (135 lb ≈ 61.23 kg >= 60 kg), profile is kg_barbell
    const traineeWithOverride = makeTrainee({
      nickname: '混用學員',
      equipmentOverrides: [
        { exerciseId: 'bb_bench_press', equipmentProfileId: 'builtin:kg_barbell' },
      ],
    });
    const prev = sessionWith(traineeWithOverride.id, '2026-08-15', [
      logged({ reps: 12, load: { value: 135, unit: 'lb' } }),
      logged({ reps: 12, load: { value: 140, unit: 'lb' } }), // heavier: ~63.5 kg -> next kg barbell weight is 65 kg
      logged({ reps: 12, load: { value: 135, unit: 'lb' } }),
    ]);
    const res = suggestProgression({
      plannedSets: threeWorkingPlanned({ value: 60, unit: 'kg' }),
      history: [prev],
      trainee: traineeWithOverride,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'lb',
    });
    expect(res?.kind).toBe('increase-load');
    expect(res?.load).toEqual({ value: 65, unit: 'kg' });
    expect(res?.previousLoad).toEqual({ value: 135, unit: 'lb' }); // raw user unit preserved
    expect(res?.deltaDisplay?.unit).toBe('lb');
    expect(res?.deltaDisplay?.value).toBeGreaterThan(0);
  });

  it('Rule 2 (increase-reps): increments reps by +1 clamped to [min, max], handles fewer/more sets and incomplete sets', () => {
    // Standard partial reps < max: [12, 11, 9] -> [12, 12, 10]
    const s1 = sessionWith(trainee.id, '2026-08-15', [
      logged({ reps: 12, load: { value: 20, unit: 'kg' } }),
      logged({ reps: 11, load: { value: 20, unit: 'kg' } }),
      logged({ reps: 9, load: { value: 20, unit: 'kg' } }),
    ]);
    const r1 = suggestProgression({
      plannedSets: threeWorkingPlanned({ value: 20, unit: 'kg' }),
      history: [s1],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      exerciseDefaultProfileId: 'builtin:kg_dumbbell',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });
    expect(r1?.kind).toBe('increase-reps');
    expect(r1?.load).toEqual({ value: 20, unit: 'kg' });
    expect(r1?.reps).toEqual([12, 12, 10]);

    // Fewer sets than planned (only 2 sets done, both 12 reps) -> 3rd set filled with min (8)
    const fewer = sessionWith(trainee.id, '2026-08-15', [
      logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
      logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
    ]);
    const rFewer = suggestProgression({
      plannedSets: threeWorkingPlanned(),
      history: [fewer],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      exerciseDefaultProfileId: 'builtin:kg_barbell',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });
    expect(rFewer?.kind).toBe('increase-reps');
    expect(rFewer?.reps).toEqual([12, 12, 8]);

    // More sets than planned (4 sets, all >= 12) -> Rule 1 increase-load!
    const moreAllCap = sessionWith(trainee.id, '2026-08-15', [
      logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
      logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
      logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
      logged({ reps: 13, load: { value: 60, unit: 'kg' } }),
    ]);
    const rMoreCap = suggestProgression({
      plannedSets: threeWorkingPlanned(),
      history: [moreAllCap],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      exerciseDefaultProfileId: 'builtin:kg_barbell',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });
    expect(rMoreCap?.kind).toBe('increase-load');
    expect(rMoreCap?.load).toEqual({ value: 62.5, unit: 'kg' });
    expect(rMoreCap?.reps).toEqual([8, 8, 8]);

    // Uncompleted working set last time prevents Rule 1 even if completed sets hit 12
    const incomplete = sessionWith(trainee.id, '2026-08-15', [
      logged({ reps: 12, load: { value: 60, unit: 'kg' }, completed: true }),
      logged({ reps: 12, load: { value: 60, unit: 'kg' }, completed: true }),
      logged({ reps: 12, load: { value: 60, unit: 'kg' }, completed: true }),
      logged({ reps: 12, load: { value: 60, unit: 'kg' }, completed: false }),
    ]);
    const rInc = suggestProgression({
      plannedSets: threeWorkingPlanned(),
      history: [incomplete],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      exerciseDefaultProfileId: 'builtin:kg_barbell',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });
    expect(rInc?.kind).toBe('increase-reps');

    // Last session reps < min ONCE (not twice) -> Rule 2 clamps rep+1 up to at least min
    const belowOnce = sessionWith(trainee.id, '2026-08-15', [
      logged({ reps: 5, load: { value: 60, unit: 'kg' } }),
      logged({ reps: 7, load: { value: 60, unit: 'kg' } }),
      logged({ reps: null, load: { value: 60, unit: 'kg' } }),
    ]);
    const rBelowOnce = suggestProgression({
      plannedSets: threeWorkingPlanned({ value: 60, unit: 'kg' }, { min: 8, max: 12 }),
      history: [belowOnce],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });
    expect(rBelowOnce?.kind).toBe('increase-reps');
    expect(rBelowOnce?.reps).toEqual([8, 8, 8]);
  });

  it('Rule 3 (warn-below-min): fires only when BOTH of the last 2 sessions have any working set < min, taking precedence over Rule 2', () => {
    const plan = threeWorkingPlanned({ value: 120, unit: 'kg' }, { min: 10, max: 15 });

    // 2 consecutive sessions with a set below 10 (same date tie-break by startedAt also tested)
    const olderOk = sessionWith(
      trainee.id,
      '2026-08-01',
      [logged({ reps: 12, load: { value: 120, unit: 'kg' } })],
      { startedAt: null },
    );
    const prev2 = sessionWith(
      trainee.id,
      '2026-08-10',
      [
        logged({ reps: 11, load: { value: 120, unit: 'kg' } }),
        logged({ reps: 9, load: { value: 120, unit: 'kg' } }),
      ],
      { startedAt: '2026-08-10T09:00:00Z' },
    );
    const prev1 = sessionWith(
      trainee.id,
      '2026-08-10',
      [
        logged({ reps: 9, load: { value: 120, unit: 'kg' } }),
        logged({ reps: 8, load: { value: 120, unit: 'kg' } }),
      ],
      { startedAt: '2026-08-10T18:00:00Z' },
    );

    const warn = suggestProgression({
      plannedSets: plan,
      history: [olderOk, prev1, prev2],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      excludeSessionId: 'current-session',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });
    expect(warn?.kind).toBe('warn-below-min');
    expect(warn?.load).toEqual({ value: 120, unit: 'kg' });
    // Maintains previous reps (9, 8) and fills missing 3rd set with min (10)
    expect(warn?.reps).toEqual([9, 8, 10]);
    expect(warn?.reasonKey).toBe('progression.reason.warnBelowMin');
    expect(warn?.reasonParams).toEqual({ minReps: 10 });

    // Non-consecutive: latest < min, second-latest >= min, third-latest < min -> must NOT warn (only last 2 matter!)
    const prev2Ok = sessionWith(trainee.id, '2026-08-12', [
      logged({ reps: 10, load: { value: 120, unit: 'kg' } }),
      logged({ reps: 10, load: { value: 120, unit: 'kg' } }),
    ]);
    const prev1Low = sessionWith(trainee.id, '2026-08-15', [
      logged({ reps: 9, load: { value: 120, unit: 'kg' } }),
    ]);
    const notWarn = suggestProgression({
      plannedSets: plan,
      history: [prev2, prev2Ok, prev1Low],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });
    expect(notWarn?.kind).toBe('increase-reps');

    // Tie-break when both sessions have same date and same startedAt (null)
    const tieA = sessionWith(
      trainee.id,
      '2026-08-12',
      [logged({ reps: 8, load: { value: 120, unit: 'kg' } })],
      { startedAt: null },
    );
    const tieB = sessionWith(
      trainee.id,
      '2026-08-12',
      [logged({ reps: 9, load: { value: 120, unit: 'kg' } })],
      { startedAt: null },
    );
    const tieWarn = suggestProgression({
      plannedSets: plan,
      history: [tieA, tieB],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    });
    expect(tieWarn?.kind).toBe('warn-below-min');
  });
});

describe('applyProgressionToEntry', () => {
  it('reverts and re-applies ONLY uncompleted eligible working sets, leaving completed and warmup/extra sets untouched', () => {
    const trainee = makeTrainee({ nickname: '套用測試' });
    const prev = sessionWith(trainee.id, '2026-08-15', [
      logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
      logged({ reps: 12, load: { value: 60, unit: 'kg' } }),
    ]);
    const suggestion = suggestProgression({
      plannedSets: [
        planned({ id: 'p1', load: { value: 60, unit: 'kg' } }),
        planned({ id: 'p2', load: { value: 60, unit: 'kg' } }),
      ],
      history: [prev],
      trainee,
      exerciseId: 'bb_bench_press',
      before: '2026-08-20',
      exerciseDefaultProfileId: 'builtin:kg_barbell',
      profiles: BUILTIN_EQUIPMENT_PROFILES,
      displayUnit: 'kg',
    })!;

    const entry: SessionEntry = {
      id: 'e1',
      slotId: 'slot1',
      exerciseId: 'bb_bench_press',
      substitutedFrom: null,
      supersetGroup: null,
      equipmentProfileId: null,
      sets: [
        logged({
          id: 'w1',
          plannedSetId: 'pw',
          type: 'warmup',
          completed: false,
          reps: 5,
          load: { value: 40, unit: 'kg' },
        }),
        logged({
          id: 's1',
          plannedSetId: 'p1',
          completed: true,
          reps: 8,
          load: { value: 62.5, unit: 'kg' },
        }),
        logged({
          id: 's2',
          plannedSetId: 'p2',
          completed: false,
          reps: 8,
          load: { value: 62.5, unit: 'kg' },
        }),
        logged({
          id: 's3',
          plannedSetId: null,
          completed: false,
          reps: 10,
          load: { value: 55, unit: 'kg' },
        }),
      ],
    };

    const reverted = applyProgressionToEntry(entry, suggestion, 'revert');
    expect(reverted.sets[0]!.actual.load).toEqual({ value: 40, unit: 'kg' }); // warmup untouched
    expect(reverted.sets[1]!.actual.load).toEqual({ value: 62.5, unit: 'kg' }); // completed untouched
    expect(reverted.sets[2]!.actual).toMatchObject({ load: { value: 60, unit: 'kg' }, reps: 12 }); // uncompleted reverted
    expect(reverted.sets[3]!.actual.load).toEqual({ value: 55, unit: 'kg' }); // extra set untouched

    const reapplied = applyProgressionToEntry(reverted, suggestion, 'apply');
    expect(reapplied.sets[1]!.actual.load).toEqual({ value: 62.5, unit: 'kg' }); // completed untouched
    expect(reapplied.sets[2]!.actual).toMatchObject({ load: { value: 62.5, unit: 'kg' }, reps: 8 });

    // Revert when previousReps[wi] is undefined (defensive fallback preserves current reps)
    const noPrevRep = { ...suggestion, previousReps: [] };
    const revertedNoPrev = applyProgressionToEntry(reapplied, noPrevRep, 'revert');
    expect(revertedNoPrev.sets[2]!.actual.reps).toBe(8);
  });
});
