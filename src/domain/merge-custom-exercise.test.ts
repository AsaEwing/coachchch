// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { currentE1rm } from './e1rm';
import { uuidv7 } from './ids';
import {
  isEligibleMergeTarget,
  planMergeCustomExercise,
  rankMergeTargets,
  type MergeTargetExercise,
} from './merge-custom-exercise';
import { exerciseHistory } from './progress';
import { CUSTOM_PREFIX } from './schema/common';
import type { Exercise } from './schema/exercise';
import type { Program } from './schema/program';
import type { Session, SessionEntry } from './schema/session';
import { lastPerformance } from './session-ops';
import { makeImportAlias, makeSession, makeTrainee } from './test-fixtures';
import { matchExercise, normalizeExerciseName } from './text-import/match';

const TS = '2026-12-01T00:00:00.000Z';

function makeProgram(traineeId: string | null, exerciseId: string): Program {
  return {
    id: uuidv7(),
    createdAt: TS,
    updatedAt: TS,
    deletedAt: null,
    traineeId,
    isTemplate: traineeId === null,
    name: '測試課表',
    startDate: null,
    weeks: [
      {
        id: uuidv7(),
        index: 1,
        note: '',
        days: [
          {
            id: uuidv7(),
            index: 1,
            name: 'Day 1',
            slots: [
              {
                id: uuidv7(),
                order: 1,
                exerciseId,
                supersetGroup: null,
                equipmentProfileId: null,
                note: '',
                sets: [],
              },
            ],
          },
        ],
      },
    ],
  };
}

function makeEntriesSession(
  traineeId: string,
  date: string,
  entries: SessionEntry[],
  over: Partial<Session> = {},
): Session {
  return makeSession(traineeId, date, [], { ...over, entries });
}

function makeCustom(over: Partial<Exercise> = {}): Exercise {
  return {
    id: `${CUSTOM_PREFIX}${uuidv7()}`,
    createdAt: TS,
    updatedAt: TS,
    deletedAt: null,
    name: { 'zh-TW': '機械式臥推' },
    primaryMuscles: ['chest'],
    secondaryMuscles: [],
    equipment: ['machine'],
    mechanic: 'compound',
    loadType: 'load',
    defaultEquipmentProfileId: null,
    unilateral: false,
    reportedAt: null,
    ...over,
  };
}

function makeTarget(over: Partial<MergeTargetExercise> & { id: string }): MergeTargetExercise {
  return {
    tier: 'default',
    name: { 'zh-TW': over.id, en: over.id },
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: [],
    ...over,
  };
}

describe('isEligibleMergeTarget & rankMergeTargets', () => {
  const custom = makeCustom({ name: { 'zh-TW': '機械式臥推', en: 'Chest Press' }, equipment: [] });
  const otherCustom = makeTarget({
    id: `${CUSTOM_PREFIX}${uuidv7()}`,
    name: { 'zh-TW': '其他自訂胸推', en: 'Other Custom Press' },
    equipment: ['machine'],
  });
  const deletedLib = makeTarget({
    id: 'deleted_press',
    name: { 'zh-TW': '機械式臥推', en: 'Deleted Press' },
    equipment: ['machine'],
    deletedAt: TS,
  });
  const chestPress = makeTarget({
    id: 'machine_chest_press',
    name: { 'zh-TW': '坐姿胸推機', en: 'Machine Bench Press' },
    aliases: { 'zh-TW': ['機械式臥推', '胸推機'] },
    equipment: ['machine'],
  });
  const inclinePress = makeTarget({
    id: 'machine_incline_chest_press',
    name: { 'zh-TW': '上斜胸推機', en: 'Machine Incline Chest Press' },
    equipment: ['machine'],
  });
  const moreRow = makeTarget({
    id: 'more_cable_row',
    tier: 'more',
    name: { 'zh-TW': '坐姿划船', en: 'Seated Row' },
    equipment: ['cable'],
  });
  const squat = makeTarget({
    id: 'bb_back_squat',
    name: { 'zh-TW': '槓鈴背蹲舉', en: 'Barbell Squat' },
    equipment: ['barbell'],
  });

  const pool: MergeTargetExercise[] = [
    { ...custom, tier: 'default' },
    otherCustom,
    deletedLib,
    squat,
    moreRow,
    inclinePress,
    chestPress,
  ];

  it('excludes self, other custom exercises, and deleted items', () => {
    expect(isEligibleMergeTarget(custom, custom.id)).toBe(false);
    expect(isEligibleMergeTarget(otherCustom, custom.id)).toBe(false);
    expect(isEligibleMergeTarget(deletedLib, custom.id)).toBe(false);
    expect(isEligibleMergeTarget(chestPress, custom.id)).toBe(true);
  });

  it('ranks library targets by similarity (including aliases & inferred equipment) and marks #1 as best', () => {
    const ranked = rankMergeTargets(custom, pool, { limit: 3 });
    expect(ranked.map((r) => r.exercise.id)).toEqual([
      'machine_chest_press',
      'machine_incline_chest_press',
      'bb_back_squat',
    ]);
    expect(ranked[0]!.best).toBe(true);
    expect(ranked[0]!.score).toBe(1);
    expect(ranked[1]!.best).toBe(false);
    expect(ranked[2]!.best).toBe(false);
    expect(ranked.every((r) => !r.exercise.id.startsWith(CUSTOM_PREFIX))).toBe(true);

    // Fuzzy (non-exact) match still marks top candidate best and orders default tier ahead of more on ties
    const fuzzyCustom = makeCustom({ name: { 'zh-TW': '胸推機械' }, equipment: ['machine'] });
    const fuzzyRanked = rankMergeTargets(fuzzyCustom, [moreRow, squat, inclinePress, chestPress]);
    expect(fuzzyRanked[0]!.best).toBe(true);
    expect(['machine_chest_press', 'machine_incline_chest_press']).toContain(
      fuzzyRanked[0]!.exercise.id,
    );

    // Zero-similarity custom name does not falsely mark best: true; keeps tier then input order
    const zeroCustom = makeCustom({ name: { 'zh-TW': '完全無關名稱' }, equipment: [] });
    const zeroRanked = rankMergeTargets(zeroCustom, [moreRow, squat, inclinePress]);
    expect(zeroRanked.map((r) => r.exercise.id)).toEqual([
      'bb_back_squat',
      'machine_incline_chest_press',
      'more_cable_row',
    ]);
    expect(zeroRanked[0]!.best).toBe(false);
  });

  it('searches library targets by official name and alias while excluding ineligible exercises', () => {
    const byAlias = rankMergeTargets(custom, pool, { query: '胸推機' });
    expect(byAlias.map((r) => r.exercise.id)).toEqual([
      'machine_chest_press',
      'machine_incline_chest_press',
    ]);
    expect(byAlias.every((r) => r.best === false)).toBe(true);

    const limited = rankMergeTargets(custom, pool, { query: '胸推機', limit: 1 });
    expect(limited).toHaveLength(1);
    expect(limited[0]!.exercise.id).toBe('machine_chest_press');
  });
});

describe('planMergeCustomExercise', () => {
  it('validates source and target preconditions', () => {
    const custom = makeCustom();
    const base = {
      customExerciseId: custom.id,
      targetExerciseId: 'machine_chest_press',
      customExercises: [custom],
      sessions: [],
      programs: [],
      importAliases: [],
      trainees: [],
      customExerciseOrigins: {},
    };
    expect(() => planMergeCustomExercise({ ...base, customExerciseId: 'bb_back_squat' })).toThrow(
      /custom exercise/i,
    );
    expect(() =>
      planMergeCustomExercise({ ...base, targetExerciseId: `${CUSTOM_PREFIX}${uuidv7()}` }),
    ).toThrow(/built-in/i);
    expect(() => planMergeCustomExercise({ ...base, targetExerciseId: '' })).toThrow(/built-in/i);
    expect(() => planMergeCustomExercise({ ...base, customExercises: [] })).toThrow(/not found/i);
    expect(() =>
      planMergeCustomExercise({
        ...base,
        customExercises: [{ ...custom, deletedAt: TS }],
      }),
    ).toThrow(/not found/i);
  });

  it('rewrites sessions, programs (trainee & template), importAliases, trainees, and kv origins without altering weights', () => {
    const custom = makeCustom({ name: { 'zh-TW': '機械式胸推' } });
    const targetId = 'machine_chest_press';
    const traineeA = makeTrainee({
      nickname: '虛構阿明',
      manual1RM: [
        { exerciseId: custom.id, load: { value: 185, unit: 'lb' }, date: '2026-11-01' },
        { exerciseId: 'bb_back_squat', load: { value: 120, unit: 'kg' }, date: '2026-11-01' },
      ],
      equipmentOverrides: [{ exerciseId: custom.id, equipmentProfileId: 'builtin:machine' }],
    });
    const traineeB = makeTrainee({
      nickname: '虛構小美',
      equipmentOverrides: [
        { exerciseId: targetId, equipmentProfileId: 'builtin:lb_dumbbell' },
        { exerciseId: custom.id, equipmentProfileId: 'builtin:machine' },
      ],
    });
    const deletedTrainee = makeTrainee({
      nickname: '已刪學員',
      deletedAt: TS,
      manual1RM: [{ exerciseId: custom.id, load: { value: 50, unit: 'kg' }, date: '2026-10-01' }],
    });
    const untouchedTrainee = makeTrainee({ nickname: '無關學員' });

    // Session 1: normal + superset + substitutedFrom pointing to custom
    const s1 = makeEntriesSession(
      traineeA.id,
      '2026-11-10',
      [
        {
          id: uuidv7(),
          slotId: null,
          exerciseId: custom.id,
          substitutedFrom: null,
          supersetGroup: 'A',
          equipmentProfileId: null,
          sets: [
            {
              id: uuidv7(),
              plannedSetId: null,
              type: 'working',
              target: null,
              actual: { reps: 8, load: { value: 135.5, unit: 'lb' }, rpe: 8 },
              completed: true,
              completedAt: TS,
              note: '',
            },
          ],
        },
        {
          id: uuidv7(),
          slotId: null,
          exerciseId: 'db_fly',
          substitutedFrom: custom.id,
          supersetGroup: 'A',
          equipmentProfileId: null,
          sets: [],
        },
      ],
      { title: '胸日' },
    );

    // Session 2: conflict session containing BOTH custom and target (plus self-substitution)
    const targetEntryId = uuidv7();
    const customEntryId = uuidv7();
    const sConflict = makeEntriesSession(
      traineeA.id,
      '2026-11-18',
      [
        {
          id: targetEntryId,
          slotId: null,
          exerciseId: targetId,
          substitutedFrom: custom.id,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [
            {
              id: uuidv7(),
              plannedSetId: null,
              type: 'working',
              target: null,
              actual: { reps: 10, load: { value: 50, unit: 'kg' }, rpe: null },
              completed: true,
              completedAt: TS,
              note: 'target-set',
            },
          ],
        },
        {
          id: customEntryId,
          slotId: null,
          exerciseId: custom.id,
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [
            {
              id: uuidv7(),
              plannedSetId: null,
              type: 'working',
              target: null,
              actual: { reps: 8, load: { value: 60, unit: 'kg' }, rpe: null },
              completed: true,
              completedAt: TS,
              note: 'custom-set',
            },
          ],
        },
      ],
      { title: '推日' },
    );

    // Session 3 & 3b: two untitled conflict sessions on the same earlier date to verify date + id sort
    const sUntitledConflictB = makeEntriesSession(
      traineeA.id,
      '2026-11-12',
      [
        {
          id: uuidv7(),
          slotId: null,
          exerciseId: custom.id,
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [],
        },
        {
          id: uuidv7(),
          slotId: null,
          exerciseId: targetId,
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [],
        },
      ],
      { id: '018f0000-0000-7000-8000-000000000002' },
    );
    const sUntitledConflictA = makeEntriesSession(
      traineeA.id,
      '2026-11-12',
      [
        {
          id: uuidv7(),
          slotId: null,
          exerciseId: custom.id,
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [],
        },
        {
          id: uuidv7(),
          slotId: null,
          exerciseId: targetId,
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [],
        },
      ],
      { id: '018f0000-0000-7000-8000-000000000001' },
    );

    const sUnrelated = makeEntriesSession(traineeA.id, '2026-11-20', [
      {
        id: uuidv7(),
        slotId: null,
        exerciseId: 'bb_back_squat',
        substitutedFrom: null,
        supersetGroup: null,
        equipmentProfileId: null,
        sets: [],
      },
    ]);
    const sDeleted = makeEntriesSession(
      traineeA.id,
      '2026-11-21',
      [
        {
          id: uuidv7(),
          slotId: null,
          exerciseId: custom.id,
          substitutedFrom: null,
          supersetGroup: null,
          equipmentProfileId: null,
          sets: [],
        },
      ],
      { deletedAt: TS },
    );

    // Programs: trainee program + template + unrelated + deleted
    const progTrainee: Program = {
      ...makeProgram(traineeA.id, custom.id),
      weeks: [
        {
          id: uuidv7(),
          index: 1,
          note: '',
          days: [
            {
              id: uuidv7(),
              index: 1,
              name: 'Day 1',
              slots: [
                {
                  id: uuidv7(),
                  order: 1,
                  exerciseId: custom.id,
                  supersetGroup: 'B',
                  equipmentProfileId: null,
                  note: '',
                  sets: [
                    {
                      id: uuidv7(),
                      index: 1,
                      type: 'working',
                      target: {
                        reps: { min: 8, max: 10 },
                        load: { value: 45, unit: 'lb' },
                        pct1RM: null,
                        rpe: null,
                        rir: null,
                        restSec: 90,
                        note: '',
                      },
                    },
                  ],
                },
                {
                  id: uuidv7(),
                  order: 2,
                  exerciseId: 'bb_back_squat',
                  supersetGroup: 'B',
                  equipmentProfileId: null,
                  note: '',
                  sets: [],
                },
              ],
            },
            {
              id: uuidv7(),
              index: 2,
              name: 'Day 2',
              slots: [
                {
                  id: uuidv7(),
                  order: 1,
                  exerciseId: 'bb_back_squat',
                  supersetGroup: null,
                  equipmentProfileId: null,
                  note: '',
                  sets: [],
                },
              ],
            },
          ],
        },
        {
          id: uuidv7(),
          index: 2,
          note: '',
          days: [],
        },
      ],
    };
    const progTemplate: Program = {
      ...makeProgram(null, custom.id),
      isTemplate: true,
    };
    const progUnrelated = makeProgram(traineeA.id, 'bb_back_squat');
    const progDeleted: Program = { ...makeProgram(traineeA.id, custom.id), deletedAt: TS };

    const aliasLive = makeImportAlias({
      source: 'gymwork',
      externalName: normalizeExerciseName('機械式胸推'),
      exerciseId: custom.id,
    });
    const aliasOther = makeImportAlias({
      source: 'hevy',
      externalName: normalizeExerciseName('其他動作'),
      exerciseId: 'bb_back_squat',
    });
    const aliasDeleted = makeImportAlias({
      source: 'gymwork',
      externalName: normalizeExerciseName('已刪別名'),
      exerciseId: custom.id,
      deletedAt: TS,
    });

    const otherCustomId = `${CUSTOM_PREFIX}${uuidv7()}`;
    const plan = planMergeCustomExercise({
      customExerciseId: custom.id,
      targetExerciseId: targetId,
      customExercises: [custom],
      sessions: [s1, sConflict, sUntitledConflictB, sUntitledConflictA, sUnrelated, sDeleted],
      programs: [progTrainee, progTemplate, progUnrelated, progDeleted],
      importAliases: [aliasLive, aliasOther, aliasDeleted],
      trainees: [traineeA, traineeB, deletedTrainee, untouchedTrainee],
      customExerciseOrigins: { [custom.id]: 'gymwork', [otherCustomId]: 'hevy' },
    });

    expect(plan.preview).toEqual({
      sessionCount: 4,
      programCount: 2,
      importAliasCount: 1,
      traineeCount: 2,
      conflicts: [
        { sessionId: sUntitledConflictA.id, date: '2026-11-12', title: null },
        { sessionId: sUntitledConflictB.id, date: '2026-11-12', title: null },
        { sessionId: sConflict.id, date: '2026-11-18', title: '推日' },
      ],
    });

    // Session 1: superset & exact lb decimal weight preserved; substitutedFrom rewritten
    const updatedS1 = plan.sessionsToUpdate.find((s) => s.id === s1.id)!;
    expect(updatedS1.entries[0]!.exerciseId).toBe(targetId);
    expect(updatedS1.entries[0]!.supersetGroup).toBe('A');
    expect(updatedS1.entries[0]!.sets[0]!.actual.load).toEqual({ value: 135.5, unit: 'lb' });
    expect(updatedS1.entries[1]!.substitutedFrom).toBe(targetId);

    // Conflict session: BOTH entries preserved independently in original order, sets NOT combined, self-sub cleared
    const updatedConflict = plan.sessionsToUpdate.find((s) => s.id === sConflict.id)!;
    expect(updatedConflict.entries).toHaveLength(2);
    expect(updatedConflict.entries[0]!.id).toBe(targetEntryId);
    expect(updatedConflict.entries[0]!.exerciseId).toBe(targetId);
    expect(updatedConflict.entries[0]!.substitutedFrom).toBeNull();
    expect(updatedConflict.entries[0]!.sets).toHaveLength(1);
    expect(updatedConflict.entries[0]!.sets[0]!.note).toBe('target-set');
    expect(updatedConflict.entries[1]!.id).toBe(customEntryId);
    expect(updatedConflict.entries[1]!.exerciseId).toBe(targetId);
    expect(updatedConflict.entries[1]!.sets).toHaveLength(1);
    expect(updatedConflict.entries[1]!.sets[0]!.note).toBe('custom-set');

    // Programs: trainee program & template rewritten, lb target load verbatim
    const updatedProg = plan.programsToUpdate.find((p) => p.id === progTrainee.id)!;
    expect(updatedProg.weeks[0]!.days[0]!.slots[0]!.exerciseId).toBe(targetId);
    expect(updatedProg.weeks[0]!.days[0]!.slots[0]!.supersetGroup).toBe('B');
    expect(updatedProg.weeks[0]!.days[0]!.slots[0]!.sets[0]!.target.load).toEqual({
      value: 45,
      unit: 'lb',
    });
    expect(plan.programsToUpdate.some((p) => p.id === progTemplate.id)).toBe(true);

    // ImportAlias rewritten -> future import of same name matches target directly as 'remembered'
    expect(plan.importAliasesToUpdate).toHaveLength(1);
    expect(plan.importAliasesToUpdate[0]!.exerciseId).toBe(targetId);
    const rematch = matchExercise(
      '機械式胸推',
      undefined,
      [{ id: targetId, tier: 'default', name: { 'zh-TW': '坐姿胸推機' }, equipment: ['machine'] }],
      plan.importAliasesToUpdate,
      'gymwork',
    );
    expect(rematch.status).toBe('remembered');
    expect(rematch.exerciseId).toBe(targetId);

    // Trainees: manual1RM lb preserved; equipmentOverrides rewritten for A, deduplicated for B
    const updatedA = plan.traineesToUpdate.find((t) => t.id === traineeA.id)!;
    expect(updatedA.manual1RM[0]).toEqual({
      exerciseId: targetId,
      load: { value: 185, unit: 'lb' },
      date: '2026-11-01',
    });
    expect(updatedA.equipmentOverrides).toEqual([
      { exerciseId: targetId, equipmentProfileId: 'builtin:machine' },
    ]);
    const updatedB = plan.traineesToUpdate.find((t) => t.id === traineeB.id)!;
    expect(updatedB.equipmentOverrides).toEqual([
      { exerciseId: targetId, equipmentProfileId: 'builtin:lb_dumbbell' },
    ]);

    // kv customExerciseOrigins cleaned up, preserving other custom exercises
    expect(plan.nextCustomExerciseOrigins).toEqual({ [otherCustomId]: 'hevy' });

    // Tombstone target returned
    expect(plan.customExerciseToTombstone.id).toBe(custom.id);
  });

  it('connects e1RM, exerciseHistory, and lastPerformance for target exercise after merging', () => {
    const custom = makeCustom({ name: { 'zh-TW': '自訂胸推' } });
    const targetId = 'machine_chest_press';
    const trainee = makeTrainee({ nickname: '虛構阿強' });

    const sCustom = makeEntriesSession(trainee.id, '2026-11-05', [
      {
        id: uuidv7(),
        slotId: null,
        exerciseId: custom.id,
        substitutedFrom: null,
        supersetGroup: null,
        equipmentProfileId: null,
        sets: [
          {
            id: uuidv7(),
            plannedSetId: null,
            type: 'working',
            target: null,
            actual: { reps: 10, load: { value: 60, unit: 'kg' }, rpe: null },
            completed: true,
            completedAt: TS,
            note: '',
          },
        ],
      },
    ]);
    const sTarget = makeEntriesSession(trainee.id, '2026-11-12', [
      {
        id: uuidv7(),
        slotId: null,
        exerciseId: targetId,
        substitutedFrom: null,
        supersetGroup: null,
        equipmentProfileId: null,
        sets: [
          {
            id: uuidv7(),
            plannedSetId: null,
            type: 'working',
            target: null,
            actual: { reps: 8, load: { value: 55, unit: 'kg' }, rpe: null },
            completed: true,
            completedAt: TS,
            note: '',
          },
        ],
      },
    ]);

    const plan = planMergeCustomExercise({
      customExerciseId: custom.id,
      targetExerciseId: targetId,
      customExercises: [custom],
      sessions: [sCustom, sTarget],
      programs: [],
      importAliases: [],
      trainees: [trainee],
      customExerciseOrigins: {},
    });

    expect(plan.nextCustomExerciseOrigins).toBeNull();

    const mergedSessions: Session[] = [plan.sessionsToUpdate[0]!, sTarget];
    const history = exerciseHistory(mergedSessions, trainee, targetId, 'load', {
      formula: 'epley',
      useRpe: false,
    });
    expect(history).toHaveLength(2);
    expect(history.map((p) => p.date)).toEqual(['2026-11-05', '2026-11-12']);

    // Best e1RM (60*(1+10/30)=80kg from the merged custom session) beats 55*(1+8/30)=69.67kg
    const e1rm = currentE1rm({
      trainee,
      exerciseId: targetId,
      loadType: 'load',
      sessions: mergedSessions,
      asOf: '2026-11-15',
      options: { formula: 'epley', useRpe: false },
    });
    expect(e1rm?.source).toBe('estimated');
    expect(e1rm?.kg).toBeCloseTo(80, 1);

    // lastPerformance right after the custom session now finds it under targetId
    const last = lastPerformance(mergedSessions, trainee.id, targetId, { before: '2026-11-10' });
    expect(last?.date).toBe('2026-11-05');
    expect(last?.sets[0]!.actual.load).toEqual({ value: 60, unit: 'kg' });
  });
});
