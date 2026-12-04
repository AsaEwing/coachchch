// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { createProgram } from './program-ops';
import {
  calculate1rm,
  exerciseHistory,
  metTarget,
  pctTable,
  percent,
  programCompletion,
  trainedExercises,
  weeklyMuscleSets,
  weekStart,
} from './progress';
import { makeSession, makeSet, makeTrainee } from './test-fixtures';

const kg = (value: number) => ({ value, unit: 'kg' as const });
const lb = (value: number) => ({ value, unit: 'lb' as const });
const set = (reps: number, load: number | null, over = {}) =>
  makeSet({ actual: { reps, load: load === null ? null : kg(load), rpe: null }, ...over });
const EPLEY = { formula: 'epley' as const, useRpe: true };

describe('exerciseHistory', () => {
  const trainee = makeTrainee();

  it('gives one point per session with best e1RM, best load, volume and PRs', () => {
    const sessions = [
      makeSession(trainee.id, '2026-11-03', [set(5, 100), set(3, 110)]),
      makeSession(trainee.id, '2026-11-01', [set(5, 90), set(5, 20, { type: 'warmup' })]),
      makeSession(trainee.id, '2026-11-05', [set(5, 95)]),
      makeSession(trainee.id, '2026-11-07', [set(1, 130, { completed: false })]),
    ];
    const points = exerciseHistory(sessions, trainee, 'bb_back_squat', 'load', EPLEY);
    expect(points.map((p) => p.date)).toEqual(['2026-11-01', '2026-11-03', '2026-11-05']);
    expect(points[0]).toMatchObject({ e1rmKg: 105, bestLoadKg: 90, volumeKg: 450, isPr: false });
    expect(points[1]!.e1rmKg).toBeCloseTo(121);
    expect(points[1]).toMatchObject({ bestLoadKg: 110, volumeKg: 830, isPr: true });
    expect(points[2]!.isPr).toBe(false);
  });

  it('skips other trainees, deleted, skipped and planned sessions, and other exercises', () => {
    const other = makeTrainee();
    const sessions = [
      makeSession(other.id, '2026-11-01', [set(5, 100)]),
      makeSession(trainee.id, '2026-11-01', [set(5, 100)], { deletedAt: '2026-11-02T00:00:00Z' }),
      makeSession(trainee.id, '2026-11-01', [set(5, 100)], { status: 'skipped' }),
      makeSession(trainee.id, '2026-11-01', [set(5, 100)], { status: 'planned' }),
      makeSession(trainee.id, '2026-11-01', [set(5, 100)], {}, 'bb_bench_press'),
    ];
    expect(exerciseHistory(sessions, trainee, 'bb_back_squat', 'load', EPLEY)).toEqual([]);
  });

  it('orders same-day sessions by creation time', () => {
    const a = makeSession(trainee.id, '2026-11-01', [set(5, 100)], {
      createdAt: '2026-11-01T09:00:00Z',
    });
    const b = makeSession(trainee.id, '2026-11-01', [set(5, 80)], {
      createdAt: '2026-11-01T08:00:00Z',
    });
    const points = exerciseHistory([a, b], trainee, 'bb_back_squat', 'load', EPLEY);
    expect(points.map((p) => p.sessionId)).toEqual([b.id, a.id]);
    expect(points[1]!.isPr).toBe(true);
  });

  it('adds bodyweight for bw_plus and converts lb', () => {
    const t = makeTrainee({ bodyMetrics: [{ date: '2026-10-01', bodyweight: kg(70) }] });
    const sessions = [
      makeSession(t.id, '2026-11-01', [
        makeSet({ actual: { reps: 10, load: null, rpe: null } }),
        makeSet({ actual: { reps: 5, load: lb(22.0462262185), rpe: null } }),
      ]),
    ];
    const [p] = exerciseHistory(sessions, t, 'pullup', 'bw_plus', EPLEY);
    expect(p).toBeUndefined();
    const withEx = sessions.map((s) => ({
      ...s,
      entries: s.entries.map((e) => ({ ...e, exerciseId: 'pullup' })),
    }));
    const [q] = exerciseHistory(withEx, t, 'pullup', 'bw_plus', EPLEY);
    expect(q!.volumeKg).toBeCloseTo(700 + 80 * 5);
    expect(q!.bestLoadKg).toBeCloseTo(10);
    expect(q!.e1rmKg).toBeCloseTo(80 * (1 + 5 / 30));
  });

  it('counts volume without bodyweight when none is known, and has no e1RM for time', () => {
    const sessions = [makeSession(trainee.id, '2026-11-01', [set(10, null)], {}, 'plank')];
    const [p] = exerciseHistory(sessions, trainee, 'plank', 'bw_plus', EPLEY);
    expect(p).toMatchObject({ e1rmKg: null, bestLoadKg: null, volumeKg: 0, lowConfidence: false });
    const timed = [
      makeSession(
        trainee.id,
        '2026-11-01',
        [makeSet({ actual: { reps: null, load: null, rpe: null } })],
        {},
        'plank',
      ),
    ];
    expect(exerciseHistory(timed, trainee, 'plank', 'time', EPLEY)[0]!.volumeKg).toBe(0);
  });

  it('flags low-confidence estimates', () => {
    const sessions = [makeSession(trainee.id, '2026-11-01', [set(15, 60)])];
    expect(
      exerciseHistory(sessions, trainee, 'bb_back_squat', 'load', EPLEY)[0]!.lowConfidence,
    ).toBe(true);
  });
});

describe('trainedExercises', () => {
  it('lists exercises with completed working sets, most recent first', () => {
    const t = makeTrainee();
    const s1 = makeSession(t.id, '2026-11-01', [set(5, 100)]);
    const s2 = makeSession(t.id, '2026-11-05', [set(5, 100)], {}, 'bb_bench_press');
    const s3 = makeSession(t.id, '2026-11-03', [set(5, 100), set(5, 100)]);
    s3.entries.push({ ...s3.entries[0]!, id: 'dup' });
    const s4 = makeSession(t.id, '2026-11-09', [set(5, 100, { completed: false })], {}, 'deadlift');
    const s5 = makeSession(t.id, '2026-11-09', [set(5, 100)], {}, 'ohp');
    const s7 = makeSession(t.id, '2026-11-09', [set(5, 100)], {}, 'dip');
    const s6 = makeSession(t.id, '2026-11-09', [set(5, 100)], { status: 'skipped' }, 'row');
    const other = makeSession('someone-else', '2026-11-09', [set(5, 100)], {}, 'row');
    expect(trainedExercises([s3, s1, s2, s4, s5, s6, s7, other], t.id)).toEqual([
      { exerciseId: 'dip', lastDate: '2026-11-09', sessions: 1 },
      { exerciseId: 'ohp', lastDate: '2026-11-09', sessions: 1 },
      { exerciseId: 'bb_bench_press', lastDate: '2026-11-05', sessions: 1 },
      { exerciseId: 'bb_back_squat', lastDate: '2026-11-03', sessions: 2 },
    ]);
  });
});

describe('programCompletion', () => {
  const t = makeTrainee();
  const program = createProgram({ name: 'P', weeks: 1, daysPerWeek: 3, traineeId: t.id });
  const [d1, d2, d3] = program.weeks[0]!.days;
  const planned = (over = {}) =>
    set(5, 100, { plannedSetId: 'p', target: { reps: 5, load: kg(100), rpe: null }, ...over });

  it('counts finished days and plan-vs-actual rates', () => {
    const sessions = [
      makeSession(
        t.id,
        '2026-11-01',
        [
          planned(),
          planned({ actual: { reps: 4, load: kg(100), rpe: null } }),
          planned({ completed: false }),
          planned({ target: null }),
          planned({ target: { reps: null, load: kg(100), rpe: null } }),
          planned({ target: { reps: null, load: null, rpe: 8 } }),
          set(5, 100),
        ],
        { programId: program.id, dayId: d1!.id },
      ),
      makeSession(t.id, '2026-11-03', [planned()], {
        programId: program.id,
        dayId: d2!.id,
        status: 'skipped',
      }),
      makeSession(t.id, '2026-11-05', [planned()], {
        programId: program.id,
        dayId: d3!.id,
        status: 'in_progress',
      }),
      makeSession(t.id, '2026-11-05', [planned()], { programId: program.id, dayId: null }),
      makeSession(t.id, '2026-11-05', [planned()], { programId: program.id, dayId: 'gone' }),
      makeSession(t.id, '2026-11-05', [planned()], { programId: 'other', dayId: d3!.id }),
      makeSession(t.id, '2026-11-05', [planned()], {
        programId: program.id,
        dayId: d3!.id,
        deletedAt: '2026-11-06T00:00:00Z',
      }),
    ];
    expect(programCompletion(program, sessions)).toEqual({
      daysDone: 2,
      daysTotal: 3,
      setsPlanned: 7,
      setsCompleted: 6,
      setsWithTarget: 5,
      setsMet: 3,
    });
  });

  it('metTarget checks reps and load in kg', () => {
    const target = { reps: 5, load: kg(45), rpe: null };
    expect(metTarget(makeSet({ target, actual: { reps: 5, load: lb(100), rpe: null } }))).toBe(
      true,
    );
    expect(metTarget(makeSet({ target, actual: { reps: 5, load: lb(95), rpe: null } }))).toBe(
      false,
    );
    expect(metTarget(makeSet({ target, actual: { reps: 5, load: null, rpe: null } }))).toBe(false);
    expect(metTarget(makeSet({ target, actual: { reps: null, load: kg(45), rpe: null } }))).toBe(
      false,
    );
    expect(metTarget(makeSet({ target: { reps: null, load: null, rpe: 8 } }))).toBe(true);
    expect(metTarget(makeSet({ target: null }))).toBe(false);
  });

  it('percent rounds and handles zero', () => {
    expect(percent(2, 3)).toBe(67);
    expect(percent(0, 0)).toBeNull();
  });
});

describe('weeklyMuscleSets', () => {
  it('counts completed working sets per primary muscle per Monday-start week', () => {
    const t = makeTrainee();
    const muscles: Record<string, string[]> = {
      bb_back_squat: ['quadriceps'],
      bb_bench_press: ['chest', 'triceps'],
    };
    const sessions = [
      makeSession(t.id, '2026-11-30', [set(5, 100), set(5, 100, { type: 'warmup' })]), // Monday
      makeSession(t.id, '2026-12-06', [set(5, 100)], {}, 'bb_bench_press'), // Sunday, same week
      makeSession(t.id, '2026-11-29', [set(5, 100), set(5, 100)]), // previous week
      makeSession(t.id, '2026-12-01', [set(5, 100, { completed: false })], {}, 'unknown'),
      makeSession(t.id, '2026-12-01', [set(5, 100)], {}, 'unknown'),
      makeSession(t.id, '2026-01-01', [set(5, 100)]), // outside the window
      makeSession('someone-else', '2026-12-01', [set(5, 100)]),
    ];
    const result = weeklyMuscleSets(sessions, t.id, (id) => muscles[id] ?? [], '2026-12-04', 2);
    expect(result.weeks).toEqual(['2026-11-23', '2026-11-30']);
    expect(Object.fromEntries(result.rows)).toEqual({
      quadriceps: [2, 1],
      chest: [0, 1],
      triceps: [0, 1],
    });
  });

  it('weekStart finds Monday', () => {
    expect(weekStart('2026-12-04')).toBe('2026-11-30');
    expect(weekStart('2026-11-30')).toBe('2026-11-30');
    expect(weekStart('2026-12-06')).toBe('2026-11-30');
  });

  it('defaults to 8 weeks', () => {
    expect(weeklyMuscleSets([], 'x', () => [], '2026-12-04').weeks).toHaveLength(8);
  });
});

describe('calculator', () => {
  it('gives both formulas and their average', () => {
    const r = calculate1rm(100, 5, null)!;
    expect(r.epley).toBeCloseTo(116.667, 2);
    expect(r.brzycki).toBeCloseTo(112.5);
    expect(r.average).toBeCloseTo((116.667 + 112.5) / 2, 2);
    expect(r.lowConfidence).toBe(false);
  });

  it('applies RPE and drops Brzycki above 12 reps', () => {
    expect(calculate1rm(100, 5, 8)!.effectiveReps).toBe(7);
    const high = calculate1rm(50, 15, null)!;
    expect(high).toMatchObject({ brzycki: null, lowConfidence: true });
    expect(high.average).toBe(high.epley);
  });

  it('rejects empty input', () => {
    expect(calculate1rm(0, 5, null)).toBeNull();
    expect(calculate1rm(100, 0, null)).toBeNull();
    expect(calculate1rm(Number.NaN, 5, null)).toBeNull();
  });

  it('builds a 50–100 % table', () => {
    const table = pctTable(200);
    expect(table).toHaveLength(11);
    expect(table[0]).toEqual({ pct: 50, value: 100 });
    expect(table[10]).toEqual({ pct: 100, value: 200 });
  });
});
