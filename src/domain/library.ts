// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { LibraryTier } from './schema/library';

/** Anything the picker can search: library exercises and custom exercises alike. */
export interface SearchableExercise {
  id: string;
  tier: LibraryTier;
  name: { 'zh-TW'?: string; en?: string };
  primaryMuscles: readonly string[];
  secondaryMuscles: readonly string[];
  equipment: readonly string[];
}

export interface SearchFilters {
  muscle?: string;
  equipment?: string;
  tier?: LibraryTier;
}

/** Fold case, full-width forms and spacing so "ｄｂ 臥推" matches "DB臥推" (§5.2 EX-2). */
export function normalizeForSearch(text: string): string {
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-_/()（）]+/g, '');
}

/**
 * Search exercises by partial name in either language, plus optional muscle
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
    const names = [exercise.name['zh-TW'] ?? '', exercise.name.en ?? ''].map(normalizeForSearch);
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
