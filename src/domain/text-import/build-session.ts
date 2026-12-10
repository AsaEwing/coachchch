// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { UnmatchedImportRecord } from '../exercise-report/types';
import { uuidv7 } from '../ids';
import { CUSTOM_PREFIX } from '../schema/common';
import type { Exercise } from '../schema/exercise';
import type { ImportAlias, ImportSource } from '../schema/import-alias';
import type { Session, SessionEntry } from '../schema/session';
import { cleanCustomExerciseName } from './common';
import { inferEquipmentFromHint, normalizeExerciseName } from './match';
import type { ExerciseMatch, ImportMappingChoice, ParsedWorkout } from './types';

export interface ResolvedImportItem {
  externalName: string;
  equipmentHint?: string;
  match: ExerciseMatch;
  choice: ImportMappingChoice;
  userChanged: boolean;
}

export interface BuildTextImportInput {
  parsed: ParsedWorkout;
  items: readonly ResolvedImportItem[];
  traineeId: string;
  resolvedDate: string;
  locale: 'zh-TW' | 'en';
  rememberAliases: boolean;
  existingAliases: readonly ImportAlias[];
  /** Minutes ahead of UTC (e.g. +480 for UTC+8). Defaults to local timezone offset for resolvedDate. */
  tzOffsetMinutes?: number;
  idGen?: () => string;
}

export interface BuiltTextImport {
  session: Omit<Session, 'createdAt' | 'updatedAt'>;
  newCustomExercises: Omit<Exercise, 'createdAt' | 'updatedAt'>[];
  aliasesToSave: Omit<ImportAlias, 'createdAt' | 'updatedAt'>[];
  unmatchedToRecord: Omit<UnmatchedImportRecord, 'recordedAt'>[];
  customOrigin: ImportSource;
}

function formatOffset(offsetMinutes: number): string {
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hh = String(Math.floor(abs / 60)).padStart(2, '0');
  const mm = String(abs % 60).padStart(2, '0');
  return `${sign}${hh}:${mm}`;
}

/** Combine YYYY-MM-DD and HH:mm into an ISO 8601 datetime string with explicit offset. */
export function buildLocalIsoDateTime(
  date: string,
  time: string,
  tzOffsetMinutes?: number,
): string {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = time.split(':').map(Number);
  const offset = tzOffsetMinutes ?? -new Date(y!, m! - 1, d!, hh!, mm!, 0).getTimezoneOffset();
  return `${date}T${time}:00${formatOffset(offset)}`;
}

/** Compute endedAt only when both a real startTime and durationMin exist. */
function buildEndedAt(
  date: string,
  startTime: string,
  durationMin: number,
  tzOffsetMinutes?: number,
): string {
  const startIso = buildLocalIsoDateTime(date, startTime, tzOffsetMinutes);
  const endMs = Date.parse(startIso) + durationMin * 60_000;
  const offset =
    tzOffsetMinutes ??
    -new Date(
      Number(date.slice(0, 4)),
      Number(date.slice(5, 7)) - 1,
      Number(date.slice(8, 10)),
      Number(startTime.slice(0, 2)),
      Number(startTime.slice(3, 5)),
      0,
    ).getTimezoneOffset();
  const shifted = new Date(endMs + offset * 60_000);
  const isoDate = `${String(shifted.getUTCFullYear()).padStart(4, '0')}-${String(shifted.getUTCMonth() + 1).padStart(2, '0')}-${String(shifted.getUTCDate()).padStart(2, '0')}`;
  const isoTime = `${String(shifted.getUTCHours()).padStart(2, '0')}:${String(shifted.getUTCMinutes()).padStart(2, '0')}`;
  return `${isoDate}T${isoTime}:00${formatOffset(offset)}`;
}

/** Decide whether an item's mapping should be persisted into `importAliases`. */
export function shouldRememberItem(item: ResolvedImportItem): boolean {
  if (item.choice.kind === 'skip') return false;
  if (item.choice.kind === 'new') return true;
  if (item.match.status === 'guess') return true;
  return item.userChanged;
}

/** Build the Session, new custom Exercises, ImportAliases, and device-local unmatched records ready to save in Dexie. */
export function buildTextImportPayload(input: BuildTextImportInput): BuiltTextImport {
  const idGen = input.idGen ?? uuidv7;
  const newCustomExercises: Omit<Exercise, 'createdAt' | 'updatedAt'>[] = [];
  const entries: SessionEntry[] = [];
  const aliasByKey = new Map<string, Omit<ImportAlias, 'createdAt' | 'updatedAt'>>();
  const unmatchedToRecord: Omit<UnmatchedImportRecord, 'recordedAt'>[] = [];

  const existingByNorm = new Map<string, ImportAlias>();
  for (const a of input.existingAliases) {
    if (!a.deletedAt && a.source === input.parsed.source) {
      existingByNorm.set(a.externalName, a);
    }
  }

  // Deduplicate newly created custom exercises within the same import by normalized name
  const createdCustomIdByNorm = new Map<string, string>();

  input.parsed.exercises.forEach((parsedExercise, index) => {
    const item = input.items[index];
    if (!item) return;

    if (item.choice.kind === 'skip') {
      unmatchedToRecord.push({
        source: input.parsed.source,
        name: item.externalName,
        outcome: 'skipped',
      });
      return;
    }

    const norm = normalizeExerciseName(item.externalName);
    let exerciseId: string;
    if (item.choice.kind === 'new') {
      unmatchedToRecord.push({
        source: input.parsed.source,
        name: item.externalName,
        outcome: 'custom',
      });
      const existingNewId = createdCustomIdByNorm.get(norm);
      if (existingNewId) {
        exerciseId = existingNewId;
      } else {
        exerciseId = `${CUSTOM_PREFIX}${idGen()}`;
        createdCustomIdByNorm.set(norm, exerciseId);
        const cleanName = cleanCustomExerciseName(item.externalName);
        const eq = inferEquipmentFromHint(item.equipmentHint, item.externalName);
        newCustomExercises.push({
          id: exerciseId,
          name: input.locale === 'en' ? { en: cleanName } : { 'zh-TW': cleanName },
          primaryMuscles: [],
          secondaryMuscles: [],
          equipment: eq ? [eq] : [],
          mechanic: null,
          loadType: 'load',
          defaultEquipmentProfileId: null,
          unilateral: false,
          reportedAt: null,
        });
      }
    } else {
      exerciseId = item.choice.exerciseId;
    }

    entries.push({
      id: idGen(),
      slotId: null,
      exerciseId,
      substitutedFrom: null,
      supersetGroup: null,
      equipmentProfileId: null,
      sets: parsedExercise.sets.map((s) => ({
        id: idGen(),
        plannedSetId: null,
        type: 'working',
        target: null,
        actual: {
          reps: s.reps,
          load: { value: s.weight.value, unit: s.weight.unit },
          rpe: null,
        },
        completed: true,
        completedAt: null,
        note: '',
      })),
    });

    if (input.rememberAliases && norm && shouldRememberItem(item)) {
      const existing = existingByNorm.get(norm);
      aliasByKey.set(norm, {
        id: existing?.id ?? idGen(),
        source: input.parsed.source,
        externalName: norm,
        exerciseId,
        deletedAt: null,
      });
    }
  });

  const startedAt = input.parsed.startTime
    ? buildLocalIsoDateTime(input.resolvedDate, input.parsed.startTime, input.tzOffsetMinutes)
    : null;
  const endedAt =
    input.parsed.startTime && input.parsed.durationMin !== undefined
      ? buildEndedAt(
          input.resolvedDate,
          input.parsed.startTime,
          input.parsed.durationMin,
          input.tzOffsetMinutes,
        )
      : null;

  const session: Omit<Session, 'createdAt' | 'updatedAt'> = {
    id: idGen(),
    traineeId: input.traineeId,
    programId: null,
    weekId: null,
    dayId: null,
    ...(input.parsed.title ? { title: input.parsed.title } : {}),
    date: input.resolvedDate,
    startedAt,
    endedAt,
    ...(input.parsed.durationMin !== undefined ? { durationMin: input.parsed.durationMin } : {}),
    status: 'completed',
    bodyweight: null,
    note: '',
    entries,
  };

  return {
    session,
    newCustomExercises,
    aliasesToSave: [...aliasByKey.values()],
    unmatchedToRecord,
    customOrigin: input.parsed.source,
  };
}
