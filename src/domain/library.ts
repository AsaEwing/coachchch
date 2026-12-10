// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { LibraryTier } from './schema/library';

export type ExerciseAliases =
  | readonly string[]
  | {
      readonly 'zh-TW'?: readonly string[];
      readonly en?: readonly string[];
    };

/** Anything the picker can search: library exercises and custom exercises alike. */
export interface SearchableExercise {
  id: string;
  tier: LibraryTier;
  name: { 'zh-TW'?: string; en?: string };
  aliases?: ExerciseAliases;
  primaryMuscles: readonly string[];
  secondaryMuscles: readonly string[];
  equipment: readonly string[];
}

export interface SearchFilters {
  muscle?: string;
  equipment?: string;
  tier?: LibraryTier;
}

const PAREN_CONTENT_RE = /[（(][^）)]*[）)]/g;
const NAME_SEPARATORS_RE = /[\s\-–—_·・/,.:：]+/g;

/** Flatten either a localized alias map or a plain alias list into an array of strings. */
export function flattenAliases(aliases?: ExerciseAliases): string[] {
  if (!aliases) return [];
  if (Array.isArray(aliases)) return [...aliases];
  const localized = aliases as {
    readonly 'zh-TW'?: readonly string[];
    readonly en?: readonly string[];
  };
  return [...(localized['zh-TW'] ?? []), ...(localized.en ?? [])];
}

/** Fold case, full-width forms and spacing so "ｄｂ 臥推" matches "DB臥推" (§5.2 EX-2). */
export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_/()（）]+/g, '');
}

/** Normalize an exercise name: NFKC, lowercase, strip parenthetical content and separators. */
export function normalizeExerciseName(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(PAREN_CONTENT_RE, '')
    .replace(NAME_SEPARATORS_RE, '');
}

export interface AliasValidatableExercise {
  id: string;
  name: { 'zh-TW'?: string; en?: string };
  aliases?: {
    readonly 'zh-TW'?: readonly string[];
    readonly en?: readonly string[];
  };
}

/**
 * Validate library aliases across all exercises:
 * - non-empty (and non-empty after normalizeExerciseName)
 * - no duplicates within the same language
 * - no collisions with any exercise's official name or another exercise's alias after normalization
 */
export function validateLibraryAliases(exercises: readonly AliasValidatableExercise[]): string[] {
  const errors: string[] = [];
  const officialByNorm = new Map<string, string>();
  for (const ex of exercises) {
    for (const raw of [ex.name['zh-TW'], ex.name.en]) {
      const norm = raw ? normalizeExerciseName(raw) : '';
      if (norm && !officialByNorm.has(norm)) officialByNorm.set(norm, ex.id);
    }
  }

  const aliasByNorm = new Map<string, { id: string; raw: string }>();
  for (const ex of exercises) {
    if (!ex.aliases) continue;
    for (const lang of ['zh-TW', 'en'] as const) {
      const list = ex.aliases[lang];
      if (!list) continue;
      const seenInLang = new Set<string>();
      for (const raw of list) {
        const norm = normalizeExerciseName(raw);
        if (raw.trim().length === 0 || norm.length === 0) {
          errors.push(`${ex.id}: empty ${lang} alias "${raw}"`);
          continue;
        }
        if (seenInLang.has(norm)) {
          errors.push(`${ex.id}: duplicate ${lang} alias "${raw}"`);
          continue;
        }
        seenInLang.add(norm);

        const officialHit = officialByNorm.get(norm);
        if (officialHit) {
          errors.push(
            `${ex.id}: ${lang} alias "${raw}" collides with official name of ${officialHit}`,
          );
          continue;
        }
        const aliasHit = aliasByNorm.get(norm);
        if (aliasHit) {
          errors.push(
            `${ex.id}: ${lang} alias "${raw}" collides with alias "${aliasHit.raw}" of ${aliasHit.id}`,
          );
          continue;
        }
        aliasByNorm.set(norm, { id: ex.id, raw });
      }
    }
  }
  return errors;
}

/**
 * Search exercises by partial name or alias in either language, plus optional muscle
 * (primary or secondary), equipment and tier filters. Default-tier results and
 * names that start with the query rank first; otherwise input order is kept.
 */
export function searchExercises<T extends SearchableExercise>(
  exercises: readonly T[],
  query: string,
  filters: SearchFilters = {},
): T[] {
  const q = normalizeForSearch(query);
  const scored: { exercise: T; score: number; index: number }[] = [];
  exercises.forEach((exercise, index) => {
    if (filters.tier && exercise.tier !== filters.tier) return;
    if (filters.equipment && !exercise.equipment.includes(filters.equipment)) return;
    if (
      filters.muscle &&
      !exercise.primaryMuscles.includes(filters.muscle) &&
      !exercise.secondaryMuscles.includes(filters.muscle)
    ) {
      return;
    }
    const names = [
      exercise.name['zh-TW'] ?? '',
      exercise.name.en ?? '',
      ...flattenAliases(exercise.aliases),
    ].map(normalizeForSearch);
    let score = exercise.tier === 'default' ? 0 : 2;
    if (q) {
      if (!names.some((n) => n.includes(q))) return;
      if (!names.some((n) => n.startsWith(q))) score += 1;
    }
    scored.push({ exercise, score, index });
  });
  return scored.sort((a, b) => a.score - b.score || a.index - b.index).map((s) => s.exercise);
}

/** Name in the requested language, falling back to the other one, then the id (§10). */
export function exerciseName(
  exercise: Pick<SearchableExercise, 'id' | 'name'>,
  locale: 'zh-TW' | 'en',
): string {
  const { name } = exercise;
  const preferred = locale === 'zh-TW' ? (name['zh-TW'] ?? name.en) : (name.en ?? name['zh-TW']);
  return preferred ?? exercise.id;
}
