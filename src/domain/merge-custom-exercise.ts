// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Pure domain logic for merging a custom exercise into a built-in library exercise (§5.2 EX-7).
import { normalizeExerciseName, searchExercises, type SearchableExercise } from './library';
import { CUSTOM_PREFIX } from './schema/common';
import type { Exercise } from './schema/exercise';
import type { ImportAlias, ImportSource } from './schema/import-alias';
import type { Program } from './schema/program';
import type { Session } from './schema/session';
import type { Trainee } from './schema/trainee';
import {
  inferEquipmentFromHint,
  scoreExerciseSimilarity,
  type MatchableExercise,
} from './text-import/match';

export type MergeTargetExercise = SearchableExercise &
  MatchableExercise & {
    deletedAt?: string | null;
  };

export interface RankedMergeTarget<T extends MergeTargetExercise = MergeTargetExercise> {
  exercise: T;
  score: number;
  best: boolean;
}

export interface MergeConflictSession {
  sessionId: string;
  date: string;
  title: string | null;
}

export interface MergeCustomExercisePreview {
  sessionCount: number;
  programCount: number;
  importAliasCount: number;
  traineeCount: number;
  conflicts: MergeConflictSession[];
}

export interface MergeCustomExerciseInput {
  customExerciseId: string;
  targetExerciseId: string;
  customExercises: readonly Exercise[];
  sessions: readonly Session[];
  programs: readonly Program[];
  importAliases: readonly ImportAlias[];
  trainees: readonly Trainee[];
  customExerciseOrigins: Readonly<Record<string, ImportSource>>;
}

export interface MergeCustomExercisePlan {
  preview: MergeCustomExercisePreview;
  customExerciseToTombstone: Exercise;
  sessionsToUpdate: Session[];
  programsToUpdate: Program[];
  importAliasesToUpdate: ImportAlias[];
  traineesToUpdate: Trainee[];
  /** Updated origin map when the custom exercise had an origin entry; null if unchanged. */
  nextCustomExerciseOrigins: Record<string, ImportSource> | null;
}

/** True only for live built-in library exercises (never self, other custom exercises, or deleted items). */
export function isEligibleMergeTarget(
  candidate: Pick<MergeTargetExercise, 'id' | 'deletedAt'>,
  sourceCustomId: string,
): boolean {
  if (candidate.id === sourceCustomId) return false;
  if (candidate.id.startsWith(CUSTOM_PREFIX)) return false;
  if (candidate.deletedAt) return false;
  return true;
}

/**
 * Filter and rank library exercises as merge targets for a custom exercise.
 * - With a non-empty `query`, delegates to `searchExercises` (matching names & aliases).
 * - Without a query, scores by similarity using `text-import/match.ts` (names, aliases, equipment)
 *   and marks the top match with `best: true` when its score > 0.
 */
export function rankMergeTargets<T extends MergeTargetExercise>(
  customExercise: Pick<Exercise, 'id' | 'name' | 'equipment'>,
  candidates: readonly T[],
  options: { query?: string; limit?: number } = {},
): RankedMergeTarget<T>[] {
  const eligible = candidates.filter((c) => isEligibleMergeTarget(c, customExercise.id));
  const query = options.query?.trim() ?? '';
  if (query) {
    const matched = searchExercises(eligible, query);
    const sliced = options.limit !== undefined ? matched.slice(0, options.limit) : matched;
    return sliced.map((exercise) => ({ exercise, score: 0, best: false }));
  }

  const rawNames = [customExercise.name['zh-TW'], customExercise.name.en].filter((n): n is string =>
    Boolean(n && n.trim()),
  );
  const equipmentSet = new Set<string>(customExercise.equipment);
  for (const raw of rawNames) {
    const inferred = inferEquipmentFromHint(undefined, raw);
    if (inferred) equipmentSet.add(inferred);
  }
  const equipmentTags = [...equipmentSet];

  const scored = eligible.map((exercise, idx) => {
    let bestScore = 0;
    let bestExact = false;
    for (const raw of rawNames) {
      const norm = normalizeExerciseName(raw);
      const res = scoreExerciseSimilarity(norm, equipmentTags, exercise);
      if (res.exact && !bestExact) {
        bestExact = true;
        bestScore = 1;
      } else if (res.score > bestScore) {
        bestScore = res.score;
      }
    }
    return {
      exercise,
      score: bestScore,
      exact: bestExact,
      tierRank: exercise.tier === 'default' ? 0 : 1,
      idx,
    };
  });

  scored.sort(
    (a, b) =>
      Number(b.exact) - Number(a.exact) ||
      b.score - a.score ||
      a.tierRank - b.tierRank ||
      a.idx - b.idx,
  );

  const sliced = options.limit !== undefined ? scored.slice(0, options.limit) : scored;
  return sliced.map((item, i) => ({
    exercise: item.exercise,
    score: item.score,
    best: i === 0 && item.score > 0,
  }));
}

/**
 * Compute the preview counts, same-session conflicts, and exact entity rewrites needed to merge
 * a custom exercise into a built-in library exercise. Never mutates input objects or weight values.
 */
export function planMergeCustomExercise(input: MergeCustomExerciseInput): MergeCustomExercisePlan {
  const { customExerciseId: fromId, targetExerciseId: targetId } = input;
  if (!fromId.startsWith(CUSTOM_PREFIX)) {
    throw new Error('Source exercise must be a custom exercise');
  }
  if (!targetId || targetId.startsWith(CUSTOM_PREFIX)) {
    throw new Error('Target exercise must be a built-in library exercise');
  }

  const customExercise = input.customExercises.find((e) => e.id === fromId && !e.deletedAt);
  if (!customExercise) {
    throw new Error('Custom exercise not found');
  }

  // 1. Sessions: rewrite exerciseId & substitutedFrom while preserving order, sets, and weights.
  const sessionsToUpdate: Session[] = [];
  const conflicts: MergeConflictSession[] = [];
  for (const session of input.sessions) {
    if (session.deletedAt) continue;
    const hasFrom = session.entries.some((e) => e.exerciseId === fromId);
    const hasTarget = session.entries.some((e) => e.exerciseId === targetId);
    if (hasFrom && hasTarget) {
      conflicts.push({
        sessionId: session.id,
        date: session.date,
        title: session.title?.trim() || null,
      });
    }

    let changed = false;
    const nextEntries = session.entries.map((entry) => {
      const nextExerciseId = entry.exerciseId === fromId ? targetId : entry.exerciseId;
      const nextSubstitutedFrom =
        entry.substitutedFrom === fromId
          ? nextExerciseId === targetId
            ? null
            : targetId
          : entry.substitutedFrom;
      if (nextExerciseId === entry.exerciseId && nextSubstitutedFrom === entry.substitutedFrom) {
        return entry;
      }
      changed = true;
      return {
        ...entry,
        exerciseId: nextExerciseId,
        substitutedFrom: nextSubstitutedFrom,
      };
    });

    if (changed) {
      sessionsToUpdate.push({ ...session, entries: nextEntries });
    }
  }
  conflicts.sort((a, b) => a.date.localeCompare(b.date) || a.sessionId.localeCompare(b.sessionId));

  // 2. Programs (both trainee programs and templates): rewrite slot.exerciseId.
  const programsToUpdate: Program[] = [];
  for (const program of input.programs) {
    if (program.deletedAt) continue;
    let changed = false;
    const nextWeeks = program.weeks.map((week) => {
      let weekChanged = false;
      const nextDays = week.days.map((day) => {
        let dayChanged = false;
        const nextSlots = day.slots.map((slot) => {
          if (slot.exerciseId !== fromId) return slot;
          dayChanged = true;
          return { ...slot, exerciseId: targetId };
        });
        if (!dayChanged) return day;
        weekChanged = true;
        return { ...day, slots: nextSlots };
      });
      if (!weekChanged) return week;
      changed = true;
      return { ...week, days: nextDays };
    });
    if (changed) {
      programsToUpdate.push({ ...program, weeks: nextWeeks });
    }
  }

  // 3. Remembered import aliases pointing to the custom exercise now point to targetId.
  const importAliasesToUpdate: ImportAlias[] = [];
  for (const alias of input.importAliases) {
    if (alias.deletedAt || alias.exerciseId !== fromId) continue;
    importAliasesToUpdate.push({ ...alias, exerciseId: targetId });
  }

  // 4. Trainees: rewrite manual1RM and equipmentOverrides referencing the custom exercise.
  const traineesToUpdate: Trainee[] = [];
  for (const trainee of input.trainees) {
    if (trainee.deletedAt) continue;
    let changed = false;

    const nextManual1RM = trainee.manual1RM.map((m) => {
      if (m.exerciseId !== fromId) return m;
      changed = true;
      return { ...m, exerciseId: targetId };
    });

    const hasTargetOverride = trainee.equipmentOverrides.some((o) => o.exerciseId === targetId);
    const nextOverrides = trainee.equipmentOverrides.flatMap((o) => {
      if (o.exerciseId !== fromId) return [o];
      changed = true;
      return hasTargetOverride ? [] : [{ ...o, exerciseId: targetId }];
    });

    if (changed) {
      traineesToUpdate.push({
        ...trainee,
        manual1RM: nextManual1RM,
        equipmentOverrides: nextOverrides,
      });
    }
  }

  // 5. Device-local kv: remove stale origin record for the merged custom exercise.
  let nextCustomExerciseOrigins: Record<string, ImportSource> | null = null;
  if (Object.prototype.hasOwnProperty.call(input.customExerciseOrigins, fromId)) {
    const copy: Record<string, ImportSource> = { ...input.customExerciseOrigins };
    delete copy[fromId];
    nextCustomExerciseOrigins = copy;
  }

  return {
    preview: {
      sessionCount: sessionsToUpdate.length,
      programCount: programsToUpdate.length,
      importAliasCount: importAliasesToUpdate.length,
      traineeCount: traineesToUpdate.length,
      conflicts,
    },
    customExerciseToTombstone: customExercise,
    sessionsToUpdate,
    programsToUpdate,
    importAliasesToUpdate,
    traineesToUpdate,
    nextCustomExerciseOrigins,
  };
}
