// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  bodyweightKgFor,
  brzycki,
  currentE1rm,
  effectiveReps,
  epley,
  estimate1rm,
  sessionE1rm,
  setE1rm,
  type E1rmOptions,
} from './e1rm';
import { makeSession, makeSet, makeTrainee } from './test-fixtures';

const EPLEY: E1rmOptions = { formula: 'epley', useRpe: true };
const BRZYCKI: E1rmOptions = { formula: 'brzycki', useRpe: true };

describe('formulas', () => {
  it('Epley returns the weight itself at one rep', () => {
    expect(epley(100, 1)).toBe(100);
    expect(epley(100, 5)).toBeCloseTo(116.667, 3);
  });

  it('Brzycki', () => {
    expect(brzycki(100, 1)).toBe(100);
    expect(brzycki(100, 5)).toBeCloseTo(112.5, 3);
  });

  it('RPE adds reps in reserve: 100 kg × 5 @ RPE 8 → r′ = 7', () => {
    expect(effectiveReps(5, 8, true)).toBe(7);
    expect(effectiveReps(5, 8, false)).toBe(5);
    expect(effectiveReps(5, null, true)).toBe(5);
    expect(estimate1rm(100, 5, 8, EPLEY)?.kg).toBeCloseTo(epley(100, 7), 10);
  });
});

describe('estimate1rm', () => {
  it('rejects zero reps or zero weight', () => {
    expect(estimate1rm(100, 0, null, EPLEY)).toBeNull();
    expect(estimate1rm(0, 5, null, EPLEY)).toBeNull();
  });

  it('flags more than 12 effective reps as low confidence', () => {
    expect(estimate1rm(60, 12, null, EPLEY)?.lowConfidence).toBe(false);
    expect(estimate1rm(60, 10, 7, EPLEY)?.lowConfidence).toBe(true);
  });

  it('Brzycki falls back to Epley above 12 effective reps', () => {
    const e = estimate1rm(60, 13, null, BRZYCKI);
    expect(e).toEqual({ kg: epley(60, 13), effectiveReps: 13, lowConfidence: true });
    expect(estimate1rm(60, 12, null, BRZYCKI)?.kg).toBeCloseTo(brzycki(60, 12), 10);
  });

  it('average mode averages both formulas', () => {
    const avg = estimate1rm(100, 5, null, { formula: 'average', useRpe: false });
    expect(avg?.kg).toBeCloseTo((epley(100, 5) + brzycki(100, 5)) / 2, 10);
  });
});

describe('setE1rm', () => {
  const load = { loadType: 'load' as const, bodyweightKg: null };

  it('ignores incomplete, warm-up and rep-less sets', () => {
    expect(setE1rm(makeSet({ completed: false }), load, EPLEY)).toBeNull();
    expect(setE1rm(makeSet({ type: 'warmup' }), load, EPLEY)).toBeNull();
    expect(
      setE1rm(makeSet({ actual: { reps: null, load: null, rpe: null } }), load, EPLEY),
    ).toBeNull();
  });

  it('uses kg internally for lb loads', () => {
    const set = makeSet({ actual: { reps: 1, load: { value: 225, unit: 'lb' }, rpe: null } });
    expect(setE1rm(set, load, EPLEY)?.kg).toBeCloseTo(102.058, 3);
  });

  it('needs a load for load-type exercises', () => {
    const set = makeSet({ actual: { reps: 5, load: null, rpe: null } });
    expect(setE1rm(set, load, EPLEY)).toBeNull();
  });

  it('bw_plus adds bodyweight and needs one', () => {
    const set = makeSet({ actual: { reps: 1, load: { value: 20, unit: 'kg' }, rpe: null } });
    expect(setE1rm(set, { loadType: 'bw_plus', bodyweightKg: 70 }, EPLEY)?.kg).toBe(90);
    expect(setE1rm(set, { loadType: 'bw_plus', bodyweightKg: null }, EPLEY)).toBeNull();
    const noLoad = makeSet({ actual: { reps: 1, load: null, rpe: null } });
    expect(setE1rm(noLoad, { loadType: 'bw_plus', bodyweightKg: 70 }, EPLEY)?.kg).toBe(70);
  });

  it('does not estimate other load types', () => {
    expect(setE1rm(makeSet(), { loadType: 'bodyweight', bodyweightKg: 70 }, EPLEY)).toBeNull();
  });

  it('derives effective RPE from actual.rir when actual.rpe is null', () => {
    const rirSet = makeSet({
      actual: { reps: 5, load: { value: 100, unit: 'kg' }, rpe: null, rir: 2 },
    });
    const rpeSet = makeSet({
      actual: { reps: 5, load: { value: 100, unit: 'kg' }, rpe: 8 },
    });
    expect(setE1rm(rirSet, load, EPLEY)).toEqual(setE1rm(rpeSet, load, EPLEY));
  });
});

describe('bodyweightKgFor', () => {
  const trainee = makeTrainee({
    bodyMetrics: [
      { date: '2026-11-01', bodyweight: { value: 70, unit: 'kg' } },
      { date: '2026-11-20', bodyweight: { value: 72, unit: 'kg' } },
      { date: '2026-11-25', bodyFatPct: 18 },
      { date: '2026-12-10', bodyweight: { value: 74, unit: 'kg' } },
      { date: '2026-10-15', bodyweight: { value: 69, unit: 'kg' } },
    ],
  });

  it('prefers the session bodyweight', () => {
    const s = makeSession(trainee.id, '2026-12-01', [], { bodyweight: { value: 160, unit: 'lb' } });
    expect(bodyweightKgFor(s, trainee)).toBeCloseTo(72.57, 2);
  });

  it('else uses the latest metric on or before the session date', () => {
    expect(bodyweightKgFor(makeSession(trainee.id, '2026-12-01', []), trainee)).toBe(72);
    expect(bodyweightKgFor(makeSession(trainee.id, '2026-11-20', []), trainee)).toBe(72);
  });

  it('returns null without any earlier metric', () => {
    expect(bodyweightKgFor(makeSession(trainee.id, '2026-10-01', []), trainee)).toBeNull();
  });
});

describe('sessionE1rm', () => {
  const trainee = makeTrainee({
    bodyMetrics: [{ date: '2026-11-01', bodyweight: { value: 70, unit: 'kg' } }],
  });

  it('takes the best qualifying set of the exercise', () => {
    const s = makeSession(trainee.id, '2026-12-01', [
      makeSet({ actual: { reps: 5, load: { value: 100, unit: 'kg' }, rpe: null } }),
      makeSet({ actual: { reps: 3, load: { value: 110, unit: 'kg' }, rpe: null } }),
      makeSet({ type: 'warmup', actual: { reps: 1, load: { value: 200, unit: 'kg' }, rpe: null } }),
    ]);
    expect(sessionE1rm(s, 'bb_back_squat', { loadType: 'load', trainee }, EPLEY)?.kg).toBeCloseTo(
      121,
      6,
    );
    expect(sessionE1rm(s, 'bb_bench_press', { loadType: 'load', trainee }, EPLEY)).toBeNull();
  });

  it('resolves bodyweight for bw_plus', () => {
    const s = makeSession(trainee.id, '2026-12-01', [
      makeSet({ actual: { reps: 1, load: { value: 10, unit: 'kg' }, rpe: null } }),
    ]);
    expect(sessionE1rm(s, 'bb_back_squat', { loadType: 'bw_plus', trainee }, EPLEY)?.kg).toBe(80);
  });

  it('ignores deleted sessions', () => {
    const s = makeSession(trainee.id, '2026-12-01', [makeSet()], {
      deletedAt: '2026-12-02T00:00:00Z',
    });
    expect(sessionE1rm(s, 'bb_back_squat', { loadType: 'load', trainee }, EPLEY)).toBeNull();
  });
});

describe('currentE1rm', () => {
  const set = (kg: number) =>
    makeSet({ actual: { reps: 1, load: { value: kg, unit: 'kg' }, rpe: null } });
  const base = {
    exerciseId: 'bb_back_squat',
    loadType: 'load' as const,
    asOf: '2026-12-04',
    options: EPLEY,
  };

  it('prefers a valid manual 1RM, newest first', () => {
    const trainee = makeTrainee({
      manual1RM: [
        { exerciseId: 'bb_back_squat', load: { value: 120, unit: 'kg' }, date: '2026-10-01' },
        {
          exerciseId: 'bb_back_squat',
          load: { value: 130, unit: 'kg' },
          date: '2026-11-01',
          validUntil: '2027-01-31',
        },
        { exerciseId: 'bb_back_squat', load: { value: 150, unit: 'kg' }, date: '2026-12-10' },
        {
          exerciseId: 'bb_back_squat',
          load: { value: 140, unit: 'kg' },
          date: '2026-11-15',
          validUntil: '2026-11-30',
        },
        { exerciseId: 'bb_bench_press', load: { value: 90, unit: 'kg' }, date: '2026-12-01' },
        { exerciseId: 'bb_back_squat', load: { value: 125, unit: 'kg' }, date: '2026-10-15' },
      ],
    });
    const sessions = [makeSession(trainee.id, '2026-12-01', [set(200)])];
    expect(currentE1rm({ ...base, trainee, sessions })).toEqual({
      source: 'manual',
      kg: 130,
      date: '2026-11-01',
    });
  });

  it('else uses the best session e1RM within 6 weeks', () => {
    const trainee = makeTrainee();
    const other = makeTrainee();
    const best = makeSession(trainee.id, '2026-11-01', [set(110)]);
    const sessions = [
      makeSession(trainee.id, '2026-10-23', [set(150)]), // exactly 42 days ago: outside
      best,
      makeSession(trainee.id, '2026-12-01', [set(100)]),
      makeSession(trainee.id, '2026-12-05', [set(160)]), // after asOf
      makeSession(other.id, '2026-12-01', [set(170)]), // other trainee
      makeSession(trainee.id, '2026-12-02', []), // nothing qualifies
    ];
    expect(currentE1rm({ ...base, trainee, sessions })).toEqual({
      source: 'estimated',
      kg: 110,
      date: '2026-11-01',
      sessionId: best.id,
      lowConfidence: false,
    });
  });

  it('returns null when nothing is available', () => {
    expect(currentE1rm({ ...base, trainee: makeTrainee(), sessions: [] })).toBeNull();
  });
});
