// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Fictional people only. Test helpers, excluded from coverage.
import { uuidv7 } from './ids';
import type { ImportAlias } from './schema/import-alias';
import type { ProjectFile } from './schema/project';
import type { LoggedSet, Session } from './schema/session';
import { DEFAULT_SETTINGS } from './schema/settings';
import type { Trainee } from './schema/trainee';

export const T0 = '2026-11-01T10:00:00+08:00';

export function makeTrainee(over: Partial<Trainee> = {}): Trainee {
  return {
    id: uuidv7(),
    createdAt: T0,
    updatedAt: T0,
    nickname: '測試阿明',
    notes: '',
    archived: false,
    bodyMetrics: [],
    manual1RM: [],
    equipmentOverrides: [],
    ...over,
  };
}

export function makeSet(over: Partial<LoggedSet> = {}): LoggedSet {
  return {
    id: uuidv7(),
    plannedSetId: null,
    type: 'working',
    target: null,
    actual: { reps: 5, load: { value: 100, unit: 'kg' }, rpe: null },
    completed: true,
    completedAt: T0,
    note: '',
    ...over,
  };
}

export function makeSession(
  traineeId: string,
  date: string,
  sets: LoggedSet[],
  over: Partial<Session> = {},
  exerciseId = 'bb_back_squat',
): Session {
  return {
    id: uuidv7(),
    createdAt: T0,
    updatedAt: T0,
    traineeId,
    programId: null,
    weekId: null,
    dayId: null,
    date,
    startedAt: null,
    endedAt: null,
    status: 'completed',
    bodyweight: null,
    note: '',
    entries: [
      {
        id: uuidv7(),
        slotId: null,
        exerciseId,
        substitutedFrom: null,
        supersetGroup: null,
        equipmentProfileId: null,
        sets,
      },
    ],
    ...over,
  };
}

export function makeImportAlias(over: Partial<ImportAlias> = {}): ImportAlias {
  return {
    id: uuidv7(),
    createdAt: T0,
    updatedAt: T0,
    source: 'hevy',
    externalName: '闊背肌下拉',
    exerciseId: 'cable_lat_pulldown',
    ...over,
  };
}

export function makeProject(over: Partial<ProjectFile> = {}): ProjectFile {
  return {
    format: 'coachchch',
    schemaVersion: 4,
    appVersion: '0.1.0',
    scope: 'project',
    exportedAt: T0,
    exportedBy: { mode: 'coach', name: '測試教練' },
    settings: DEFAULT_SETTINGS,
    equipmentProfiles: [],
    customExercises: [],
    importAliases: [],
    trainees: [],
    programs: [],
    sessions: [],
    meta: { lastExportAt: null },
    ...over,
  };
}
