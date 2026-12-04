// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Pure conversion from free-exercise-db records to coachchch library exercises.
import type { LoadType } from '../../src/domain/schema/exercise';
import {
  LibraryExercise,
  type Equipment,
  type ExerciseCategory,
  type Muscle,
} from '../../src/domain/schema/library';

/** One record of free-exercise-db's dist/exercises.json. */
export interface SourceExercise {
  id: string;
  name: string;
  force: 'push' | 'pull' | 'static' | null;
  level: 'beginner' | 'intermediate' | 'expert';
  mechanic: 'compound' | 'isolation' | null;
  equipment: Equipment | null;
  primaryMuscles: Muscle[];
  secondaryMuscles: Muscle[];
  instructions: string[];
  category: ExerciseCategory;
}

/** A hand-maintained entry of data/exercise-curation.json (the default tier). */
export interface Curation {
  sourceId: string;
  id: string;
  zh: string;
  loadType?: LoadType;
  unilateral?: boolean;
  equipmentProfileId?: string | null;
}

/** `Barbell_Squat` → `barbell_squat`; `3_4_Sit-Up` → `3_4_sit_up`. */
export function toSnakeId(sourceId: string): string {
  return sourceId
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

export function defaultLoadType(source: SourceExercise): LoadType {
  if (source.category === 'cardio' || source.category === 'stretching') return 'time';
  if (source.equipment === 'body only' || source.equipment === 'bands') return 'bodyweight';
  return 'load';
}

export function defaultEquipmentProfile(source: SourceExercise): string | null {
  switch (source.equipment) {
    // E-Z bars weigh less than the 20 kg bar of the built-in barbell profile, so they get none.
    case 'barbell':
      return 'builtin:kg_barbell';
    case 'dumbbell':
      return 'builtin:kg_dumbbell';
    case 'machine':
    case 'cable':
      return 'builtin:machine';
    default:
      return null;
  }
}

/** Convert one source record; curated records become the default tier. */
export function convertExercise(
  source: SourceExercise,
  commit: string,
  curation?: Curation,
): LibraryExercise {
  return LibraryExercise.parse({
    id: curation?.id ?? toSnakeId(source.id),
    tier: curation ? 'default' : 'more',
    name: curation ? { 'zh-TW': curation.zh, en: source.name } : { en: source.name },
    primaryMuscles: source.primaryMuscles,
    secondaryMuscles: source.secondaryMuscles,
    equipment: source.equipment ? [source.equipment] : [],
    mechanic: source.mechanic,
    force: source.force ?? null,
    level: source.level,
    category: source.category,
    loadType: curation?.loadType ?? defaultLoadType(source),
    defaultEquipmentProfileId:
      curation?.equipmentProfileId !== undefined
        ? curation.equipmentProfileId
        : defaultEquipmentProfile(source),
    unilateral: curation?.unilateral ?? false,
    instructions: { en: source.instructions },
    source: { name: 'free-exercise-db', id: source.id, commit },
  });
}

/**
 * Convert the whole source. Throws on duplicate output ids, unknown curated
 * source ids, or ids that were retired and must never be reused.
 */
export function convertAll(
  sources: readonly SourceExercise[],
  commit: string,
  curations: readonly Curation[],
  retiredIds: readonly string[] = [],
): LibraryExercise[] {
  const bySource = new Map(curations.map((c) => [c.sourceId, c]));
  const known = new Set(sources.map((s) => s.id));
  const missing = curations.filter((c) => !known.has(c.sourceId)).map((c) => c.sourceId);
  if (missing.length) throw new Error(`Curated source ids not found: ${missing.join(', ')}`);

  const result = sources.map((s) => convertExercise(s, commit, bySource.get(s.id)));
  const seen = new Set<string>();
  const retired = new Set(retiredIds);
  for (const e of result) {
    if (seen.has(e.id)) throw new Error(`Duplicate exercise id: ${e.id}`);
    if (retired.has(e.id)) throw new Error(`Retired exercise id reused: ${e.id}`);
    seen.add(e.id);
  }
  return result.sort((a, b) => a.id.localeCompare(b.id));
}
