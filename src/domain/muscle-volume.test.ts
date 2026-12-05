// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  calendarWeekRange,
  DEFAULT_WEEKLY_MUSCLE_TARGETS,
  diffWeeklyTargets,
  exerciseMuscleCredits,
  mapRawMuscleToGroup,
  MUSCLE_GROUPS,
  muscleStatus,
  resolveWeeklyTargets,
  weeklyMuscleVolume,
  type ExerciseMuscles,
} from './muscle-volume';
import { makeSession, makeSet } from './test-fixtures';

const LIB: Record<string, ExerciseMuscles> = {
  bb_bench_press: { primary: ['chest'], secondary: ['shoulders', 'triceps'] },
  bb_row: { primary: ['lats', 'middle back'], secondary: ['biceps', 'traps', 'lats'] },
  bw_plank: { primary: ['abdominals'], secondary: [] },
  shrug: { primary: ['traps', 'neck'], secondary: ['forearms'] },
  custom_empty: { primary: [], secondary: [] },
  custom_unknown: { primary: ['unknown_muscle'], secondary: ['another_unknown'] },
};

describe('muscle-volume', () => {
  it('maps all 17 free-exercise-db muscles to the 15 canonical groups', () => {
    const expected: [string, string][] = [
      ['chest', 'chest'],
      ['lats', 'back'],
      ['middle back', 'back'],
      ['shoulders', 'shoulders'],
      ['quadriceps', 'quadriceps'],
      ['glutes', 'glutes'],
      ['hamstrings', 'hamstrings'],
      ['biceps', 'biceps'],
      ['triceps', 'triceps'],
      ['abdominals', 'abdominals'],
      ['calves', 'calves'],
      ['lower back', 'lower_back'],
      ['adductors', 'adductors'],
      ['abductors', 'abductors'],
      ['forearms', 'forearms'],
      ['traps', 'traps'],
      ['neck', 'traps'],
    ];
    for (const [raw, group] of expected) {
      expect(mapRawMuscleToGroup(raw)).toBe(group);
    }
    expect(mapRawMuscleToGroup(' LATS ')).toBe('back');
    expect(mapRawMuscleToGroup('not-a-muscle')).toBeNull();
    expect(MUSCLE_GROUPS).toHaveLength(15);
  });

  it('resolves weekly targets with trainee > settings > default precedence and diffs cleanly', () => {
    expect(resolveWeeklyTargets()).toEqual(DEFAULT_WEEKLY_MUSCLE_TARGETS);
    const resolved = resolveWeeklyTargets({ chest: 12, back: 14 }, { chest: 8 });
    expect(resolved.chest).toBe(8);
    expect(resolved.back).toBe(14);
    expect(resolved.quadriceps).toBe(10);
    expect(resolved.traps).toBe(4);

    expect(
      diffWeeklyTargets(DEFAULT_WEEKLY_MUSCLE_TARGETS, DEFAULT_WEEKLY_MUSCLE_TARGETS),
    ).toBeUndefined();
    expect(diffWeeklyTargets(resolved, DEFAULT_WEEKLY_MUSCLE_TARGETS)).toEqual({
      chest: 8,
      back: 14,
    });
  });

  it('computes Monday-Sunday calendar week ranges for this week and last week', () => {
    // 2026-12-04 is a Friday -> Mon 2026-11-30 to Sun 2026-12-06
    expect(calendarWeekRange('2026-12-04')).toEqual({
      start: '2026-11-30',
      end: '2026-12-06',
    });
    expect(calendarWeekRange('2026-12-04', -1)).toEqual({
      start: '2026-11-23',
      end: '2026-11-29',
    });
    // Sunday stays in the same Mon-Sun week
    expect(calendarWeekRange('2026-12-06', 0)).toEqual({
      start: '2026-11-30',
      end: '2026-12-06',
    });
  });

  it('classifies untrained, under, met, and over statuses including target=0 edge case', () => {
    expect(muscleStatus(0, 10)).toBe('untrained');
    expect(muscleStatus(0, 0)).toBe('untrained');
    expect(muscleStatus(9.5, 10)).toBe('under');
    expect(muscleStatus(10, 10)).toBe('met');
    expect(muscleStatus(14.5, 10)).toBe('met');
    expect(muscleStatus(15, 10)).toBe('over');
    expect(muscleStatus(1, 0)).toBe('over');
  });

  it('computes per-set muscle credits taking max credit once per group', () => {
    expect(exerciseMuscleCredits(undefined).size).toBe(0);
    const row = exerciseMuscleCredits(LIB.bb_row);
    // lats + middle back both map to 'back' -> counted once as 1 (even though lats is also in secondary)
    expect(row.get('back')).toBe(1);
    expect(row.get('biceps')).toBe(0.5);
    expect(row.get('traps')).toBe(0.5);

    const shrug = exerciseMuscleCredits(LIB.shrug);
    // traps + neck both map to 'traps' -> counted once as 1
    expect(shrug.get('traps')).toBe(1);
    expect(shrug.get('forearms')).toBe(0.5);

    expect(exerciseMuscleCredits(LIB.custom_unknown).size).toBe(0);
  });

  it('aggregates weekly sets, excludes warmups/skipped/planned/deleted/other trainees, tracks unmapped & recency', () => {
    const T = '01900000-0000-7000-8000-000000000001';
    const OTHER = '01900000-0000-7000-8000-000000000002';

    const sThisWeek = makeSession(T, '2026-12-04', [], {
      entries: [
        {
          id: '01900000-0000-7000-8000-000000000101',
          slotId: null,
          exerciseId: 'bb_bench_press',
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [
            makeSet({ type: 'warmup', completed: true }), // excluded
            makeSet({ type: 'working', completed: false }), // excluded
            makeSet({ type: 'working', completed: true }),
            makeSet({ type: 'working', completed: true }),
            makeSet({ type: 'drop', completed: true }),
            makeSet({ type: 'failure', completed: true }),
          ],
        },
        {
          id: '01900000-0000-7000-8000-000000000102',
          slotId: null,
          exerciseId: 'bw_plank', // time exercise still counts sets
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [
            makeSet({
              actual: { reps: null, load: null, rpe: null, durationSec: 60 },
              completed: true,
            }),
            makeSet({
              actual: { reps: null, load: null, rpe: null, durationSec: 60 },
              completed: true,
            }),
          ],
        },
        {
          id: '01900000-0000-7000-8000-000000000103',
          slotId: null,
          exerciseId: 'custom_empty', // unmapped
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [makeSet({ completed: true }), makeSet({ completed: true })],
        },
        {
          id: '01900000-0000-7000-8000-000000000104',
          slotId: null,
          exerciseId: 'custom_unknown', // unmapped
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [makeSet({ completed: false })], // 0 working completed -> ignored
        },
      ],
    });

    // Earlier this week (2026-12-01): 6 more bench sets -> chest total 10 (met), shoulders 5, triceps 5
    // + 6 shrug sets -> traps total 6 (6 >= 4 * 1.5 -> over!), forearms 3
    const sEarlier = makeSession(T, '2026-12-01', [], {
      entries: [
        {
          id: '01900000-0000-7000-8000-000000000105',
          slotId: null,
          exerciseId: 'bb_bench_press',
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: Array.from({ length: 6 }, () => makeSet({ completed: true })),
        },
        {
          id: '01900000-0000-7000-8000-000000000106',
          slotId: null,
          exerciseId: 'shrug',
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: Array.from({ length: 6 }, () => makeSet({ completed: true })),
        },
      ],
    });

    // Last week (2026-11-26, 8 days before 2026-12-04): 3 rows -> back recency = 8 days, 0 sets this week
    const sLastWeek = makeSession(T, '2026-11-26', [], {
      entries: [
        {
          id: '01900000-0000-7000-8000-000000000107',
          slotId: null,
          exerciseId: 'bb_row',
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: Array.from({ length: 3 }, () => makeSet({ completed: true })),
        },
      ],
    });

    // Outside 4-week window (2026-10-01), skipped, planned, deleted, and other trainee -> all ignored
    const sOld = makeSession(T, '2026-10-01', [makeSet({ completed: true })]);
    const sSkipped = makeSession(T, '2026-12-04', [makeSet({ completed: true })], {
      status: 'skipped',
    });
    const sPlanned = makeSession(T, '2026-12-04', [makeSet({ completed: true })], {
      status: 'planned',
    });
    const sDeleted = makeSession(T, '2026-12-04', [makeSet({ completed: true })], {
      deletedAt: '2026-12-04T12:00:00Z',
    });
    const sOther = makeSession(OTHER, '2026-12-04', [makeSet({ completed: true })]);

    const res = weeklyMuscleVolume({
      sessions: [sEarlier, sThisWeek, sLastWeek, sOld, sSkipped, sPlanned, sDeleted, sOther],
      traineeId: T,
      today: '2026-12-04',
      musclesOf: (id) => LIB[id],
    });

    expect(res.start).toBe('2026-11-30');
    expect(res.end).toBe('2026-12-06');
    expect(res.totalGroups).toBe(15);
    expect(res.unmappedSets).toBe(2);
    // chest (10/10 met) + traps (6/4 over) = 2 metCount
    expect(res.metCount).toBe(2);

    const byGroup = new Map(res.groups.map((g) => [g.group, g]));
    expect(byGroup.get('chest')).toMatchObject({
      sets: 10,
      target: 10,
      status: 'met',
      daysSinceLastTrained: 0,
    });
    expect(byGroup.get('shoulders')).toMatchObject({
      sets: 5,
      target: 10,
      status: 'under',
      daysSinceLastTrained: 0,
    });
    expect(byGroup.get('triceps')).toMatchObject({
      sets: 5,
      target: 6,
      status: 'under',
      daysSinceLastTrained: 0,
    });
    expect(byGroup.get('abdominals')).toMatchObject({
      sets: 2,
      target: 6,
      status: 'under',
      daysSinceLastTrained: 0,
    });
    expect(byGroup.get('traps')).toMatchObject({
      sets: 6,
      target: 4,
      status: 'over',
      daysSinceLastTrained: 3,
    });
    expect(byGroup.get('forearms')).toMatchObject({
      sets: 3,
      target: 4,
      status: 'under',
      daysSinceLastTrained: 3,
    });
    expect(byGroup.get('back')).toMatchObject({
      sets: 0,
      target: 10,
      status: 'untrained',
      daysSinceLastTrained: 8,
    });
    expect(byGroup.get('quadriceps')).toMatchObject({
      sets: 0,
      status: 'untrained',
      daysSinceLastTrained: null,
    });

    // Verify sorting: untrained -> under -> met -> over
    const ranks = res.groups.map((g) => g.status);
    const rankNum = (s: string) => ['untrained', 'under', 'met', 'over'].indexOf(s);
    for (let i = 1; i < ranks.length; i++) {
      expect(rankNum(ranks[i]!)).toBeGreaterThanOrEqual(rankNum(ranks[i - 1]!));
    }
    expect(res.groups.at(-1)?.group).toBe('traps');

    // Last week query picks up sLastWeek (3 back sets) and handles target=0,
    // plus an unmapped entry outside the target week & a future-dated session in the same week
    const sFutureInWeek = makeSession(
      T,
      '2026-12-05',
      [makeSet({ completed: true })],
      {},
      'bb_bench_press',
    );
    const lastRes = weeklyMuscleVolume({
      sessions: [sThisWeek, sLastWeek, sFutureInWeek],
      traineeId: T,
      today: '2026-12-04',
      weekOffset: -1,
      targets: { ...DEFAULT_WEEKLY_MUSCLE_TARGETS, back: 0 },
      musclesOf: (id) => LIB[id],
    });
    const lastBack = lastRes.groups.find((g) => g.group === 'back')!;
    expect(lastBack).toMatchObject({ sets: 3, target: 0, status: 'over', ratio: Infinity });

    const withFuture = weeklyMuscleVolume({
      sessions: [sFutureInWeek],
      traineeId: T,
      today: '2026-12-04',
      musclesOf: (id) => LIB[id],
    });
    expect(withFuture.groups.find((g) => g.group === 'chest')).toMatchObject({
      sets: 1,
      daysSinceLastTrained: null,
    });
  });
});
