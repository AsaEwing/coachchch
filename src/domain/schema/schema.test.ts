// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '../ids';
import { makeProject, T0 } from '../test-fixtures';
import { EquipmentProfileId, ExerciseId, Weight } from './common';
import { EquipmentProfile } from './equipment';
import { Exercise } from './exercise';
import { PlannedTarget, Program } from './program';
import { LoggedSet } from './session';
import { ProjectFile } from './project';
import { Trainee } from './trainee';

const ok = (schema: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) =>
  schema.safeParse(v).success;

describe('Weight', () => {
  it('keeps value and unit as entered', () => {
    expect(Weight.parse({ value: 22.5, unit: 'lb' })).toEqual({ value: 22.5, unit: 'lb' });
  });
  it('rejects unknown units, negatives and non-finite values', () => {
    expect(ok(Weight, { value: 10, unit: 'stone' })).toBe(false);
    expect(ok(Weight, { value: -1, unit: 'kg' })).toBe(false);
    expect(ok(Weight, { value: Infinity, unit: 'kg' })).toBe(false);
  });
});

describe('ids', () => {
  it('exercise ids are snake_case or custom:<uuidv7>', () => {
    expect(ok(ExerciseId, 'bb_back_squat')).toBe(true);
    expect(ok(ExerciseId, `custom:${uuidv7()}`)).toBe(true);
    expect(ok(ExerciseId, 'BackSquat')).toBe(false);
    expect(ok(ExerciseId, 'custom:nope')).toBe(false);
  });
  it('equipment profile ids are builtin:<snake_case> or uuidv7', () => {
    expect(ok(EquipmentProfileId, 'builtin:kg_barbell')).toBe(true);
    expect(ok(EquipmentProfileId, uuidv7())).toBe(true);
    expect(ok(EquipmentProfileId, 'builtin:Kg')).toBe(false);
  });
  it('entities require UUID v7', () => {
    const t = {
      id: 'abc',
      createdAt: T0,
      updatedAt: T0,
      nickname: 'x',
      notes: '',
      archived: false,
      bodyMetrics: [],
      manual1RM: [],
      equipmentOverrides: [],
    };
    expect(ok(Trainee, t)).toBe(false);
    expect(ok(Trainee, { ...t, id: uuidv7() })).toBe(true);
  });
});

describe('EquipmentProfile', () => {
  const base = { id: 'builtin:x', createdAt: T0, updatedAt: T0, name: 'x', unit: 'kg' };
  it('step requires min <= max', () => {
    expect(ok(EquipmentProfile, { ...base, mode: 'step', min: 5, max: 50, step: 5 })).toBe(true);
    expect(ok(EquipmentProfile, { ...base, mode: 'step', min: 50, max: 5, step: 5 })).toBe(false);
  });
  it('plates need positive weights and whole pairs', () => {
    expect(
      ok(EquipmentProfile, {
        ...base,
        mode: 'plates',
        bar: 20,
        plates: [{ weight: 20, pairs: 2 }],
      }),
    ).toBe(true);
    expect(
      ok(EquipmentProfile, {
        ...base,
        mode: 'plates',
        bar: 20,
        plates: [{ weight: 20, pairs: 1.5 }],
      }),
    ).toBe(false);
    expect(ok(EquipmentProfile, { ...base, mode: 'plates', bar: 20, plates: [20] })).toBe(false);
  });
  it('list cannot be empty', () => {
    expect(ok(EquipmentProfile, { ...base, mode: 'list', list: [] })).toBe(false);
  });
});

describe('Exercise', () => {
  const ex = {
    id: `custom:${uuidv7()}`,
    createdAt: T0,
    updatedAt: T0,
    name: { 'zh-TW': '地雷管單臂推' },
    primaryMuscles: ['shoulders'],
    secondaryMuscles: [],
    equipment: ['barbell'],
    mechanic: 'compound',
    loadType: 'load',
    defaultEquipmentProfileId: 'builtin:kg_barbell',
    unilateral: true,
    reportedAt: null,
  };
  it('needs at least one localized name', () => {
    expect(ok(Exercise, ex)).toBe(true);
    expect(ok(Exercise, { ...ex, name: { en: 'Landmine Press' } })).toBe(true);
    expect(ok(Exercise, { ...ex, name: {} })).toBe(false);
  });
});

describe('PlannedTarget', () => {
  const t = {
    reps: { min: 5, max: 5 },
    load: null,
    pct1RM: 75,
    rpe: 8,
    rir: null,
    restSec: 180,
    note: '',
  };
  it('load and pct1RM are mutually exclusive', () => {
    expect(ok(PlannedTarget, t)).toBe(true);
    expect(ok(PlannedTarget, { ...t, load: { value: 60, unit: 'kg' } })).toBe(false);
  });
  it('rep range must be ordered and RPE within 1–10', () => {
    expect(ok(PlannedTarget, { ...t, reps: { min: 8, max: 5 } })).toBe(false);
    expect(ok(PlannedTarget, { ...t, rpe: 11 })).toBe(false);
  });
});

describe('Program', () => {
  it('parses a nested template', () => {
    const program = {
      id: uuidv7(),
      createdAt: T0,
      updatedAt: T0,
      traineeId: null,
      isTemplate: true,
      name: '8 週增肌',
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
              name: '下肢',
              slots: [
                {
                  id: uuidv7(),
                  order: 1,
                  exerciseId: 'bb_back_squat',
                  supersetGroup: 'A',
                  equipmentProfileId: null,
                  note: '',
                  sets: [
                    {
                      id: uuidv7(),
                      index: 1,
                      type: 'working',
                      target: {
                        reps: { min: 5, max: 5 },
                        load: null,
                        pct1RM: 75,
                        rpe: null,
                        rir: 2,
                        restSec: 180,
                        note: '',
                      },
                    },
                  ],
                },
              ],
            },
          ],
        },
      ],
    };
    expect(ok(Program, program)).toBe(true);
  });
});

describe('ProjectFile', () => {
  it('accepts the fixture project and rejects other versions', () => {
    expect(ok(ProjectFile, makeProject())).toBe(true);
    expect(ok(ProjectFile, { ...makeProject(), schemaVersion: 5 })).toBe(false);
    expect(
      ok(ProjectFile, {
        ...makeProject(),
        settings: { ...makeProject().settings, weeklyMuscleTargets: { chest: 12, back: 10 } },
      }),
    ).toBe(true);
    expect(
      ok(ProjectFile, {
        ...makeProject(),
        settings: { ...makeProject().settings, weeklyMuscleTargets: { chest: 99 } },
      }),
    ).toBe(false);
  });
});

describe('time and distance', () => {
  const set = {
    id: uuidv7(),
    plannedSetId: null,
    type: 'working',
    target: null,
    actual: { reps: null, load: null, rpe: 6 },
    completed: true,
    completedAt: T0,
    note: '',
  };
  it('fields are optional so existing data stays valid', () => {
    expect(ok(LoggedSet, set)).toBe(true);
  });
  it('accepts a run with distance and duration', () => {
    const run = {
      ...set,
      actual: { ...set.actual, durationSec: 1690, distance: { value: 5, unit: 'km' } },
    };
    expect(LoggedSet.parse(run).actual.distance).toEqual({ value: 5, unit: 'km' });
  });
  it('rejects unknown distance units and fractional seconds', () => {
    expect(
      ok(LoggedSet, { ...set, actual: { ...set.actual, distance: { value: 5, unit: 'yd' } } }),
    ).toBe(false);
    expect(ok(LoggedSet, { ...set, actual: { ...set.actual, durationSec: 1.5 } })).toBe(false);
  });
  it('planned targets can hold a duration', () => {
    const target = {
      reps: null,
      load: null,
      pct1RM: null,
      rpe: null,
      rir: null,
      restSec: 60,
      durationSec: 60,
      distance: null,
      note: '',
    };
    expect(ok(PlannedTarget, target)).toBe(true);
  });
});
