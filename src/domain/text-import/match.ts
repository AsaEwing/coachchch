// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import {
  flattenAliases,
  normalizeExerciseName,
  type ExerciseAliases,
  type SearchableExercise,
} from '../library';
import type { ImportAlias, ImportSource } from '../schema/import-alias';
import type { ExerciseMatch, MatchCandidate } from './types';

export { normalizeExerciseName };

export const GUESS_THRESHOLD = 0.45;
export const CANDIDATE_THRESHOLD = 0.3;
export const EQUIPMENT_BONUS = 0.15;
export const MAX_FUZZY_SCORE = 0.99;
export const MAX_CANDIDATES = 3;

const EQUIPMENT_HINT_MAP: readonly (readonly [RegExp, string])[] = [
  [/滑輪|纜繩|繩索|cable/i, 'cable'],
  [
    /訓練機|器械|機械|機器|史密斯|推機|划船機|夾胸機|蝴蝶機|飛鳥機|彎舉機|伸展機|撐體機|勾腿機|伸腿機|踢腿機|蹬腿機|夾腿機|開腿機|外展機|內收機|提踵機|舉踵機|深蹲機|捲腹機|側平舉機|下拉機|machine|smith/i,
    'machine',
  ],
  [/啞鈴|dumbbell|\bdb\b/i, 'dumbbell'],
  [/槓鈴|barbell|\bbb\b/i, 'barbell'],
  [/壺鈴|kettlebell|\bkb\b/i, 'kettlebells'],
  [/彈力帶|阻力帶|band/i, 'bands'],
  [/曲槓|w槓|ez/i, 'e-z curl bar'],
  [/徒手|自體重|bodyweight|body\s*only/i, 'body only'],
];

export interface MatchableExercise extends Pick<SearchableExercise, 'id' | 'name' | 'equipment'> {
  tier?: 'default' | 'more';
  aliases?: ExerciseAliases;
}

function matchEquipmentTag(text?: string): string | null {
  if (!text) return null;
  for (const [pattern, tag] of EQUIPMENT_HINT_MAP) {
    if (pattern.test(text)) return tag;
  }
  return null;
}

/**
 * Map an external equipment hint (e.g. 「滑輪機」, "Machine") to a library equipment tag.
 * When the hint is absent or unrecognized, falls back to inferring from the full external name.
 */
export function inferEquipmentFromHint(hint?: string, fallbackName?: string): string | null {
  return matchEquipmentTag(hint) ?? matchEquipmentTag(fallbackName);
}

function charBigrams(s: string): string[] {
  if (s.length === 1) return [s];
  const out: string[] = [];
  for (let i = 0; i < s.length - 1; i++) {
    out.push(s.slice(i, i + 2));
  }
  return out;
}

/** Character bigram multiset Dice coefficient in [0, 1]. */
export function diceBigramSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const bigramsA = charBigrams(a);
  const bigramsB = charBigrams(b);
  const counts = new Map<string, number>();
  for (const g of bigramsB) {
    counts.set(g, (counts.get(g) ?? 0) + 1);
  }
  let hits = 0;
  for (const g of bigramsA) {
    const remaining = counts.get(g) ?? 0;
    if (remaining > 0) {
      hits += 1;
      counts.set(g, remaining - 1);
    }
  }
  return (2 * hits) / (bigramsA.length + bigramsB.length);
}

/** Score a normalized query name and optional equipment tags against an exercise's names and aliases. */
export function scoreExerciseSimilarity(
  normalizedQuery: string,
  equipmentTags: readonly string[],
  exercise: MatchableExercise,
): { score: number; exact: boolean } {
  if (!normalizedQuery) return { score: 0, exact: false };
  const names = [
    exercise.name['zh-TW'] ?? '',
    exercise.name.en ?? '',
    ...flattenAliases(exercise.aliases),
  ]
    .map(normalizeExerciseName)
    .filter(Boolean);

  const exact = names.includes(normalizedQuery);
  if (exact) return { score: 1, exact: true };

  let score = 0;
  for (const n of names) {
    const s = diceBigramSimilarity(normalizedQuery, n);
    if (s > score) score = s;
  }
  if (equipmentTags.some((tag) => exercise.equipment.includes(tag))) {
    score = Math.min(score + EQUIPMENT_BONUS, MAX_FUZZY_SCORE);
  }
  return { score, exact: false };
}

/**
 * Match an external exercise name against remembered project aliases and the exercise library.
 * - 'remembered': exact normalized match in live aliases whose target exercise still exists.
 * - 'matched': exact normalized match against an exercise name or alias in the library.
 * - 'guess': best fuzzy score >= GUESS_THRESHOLD (0.45); UI prompts user to confirm.
 * - 'new': below threshold; defaults to creating a custom exercise.
 */
export function matchExercise(
  externalName: string,
  equipmentHint: string | undefined,
  library: readonly MatchableExercise[],
  aliases: readonly ImportAlias[],
  source?: ImportSource,
): ExerciseMatch {
  const norm = normalizeExerciseName(externalName);
  const byId = new Set(library.map((e) => e.id));

  // 1. Remembered alias (project-wide, optionally filtered by source)
  const remembered = aliases.find(
    (a) =>
      !a.deletedAt &&
      a.externalName === norm &&
      (!source || a.source === source) &&
      byId.has(a.exerciseId),
  );

  // Compute fuzzy candidates so the mapping sheet can still show alternatives
  const equipmentTag = inferEquipmentFromHint(equipmentHint, externalName);
  const equipmentTags = equipmentTag ? [equipmentTag] : [];
  const scored: {
    exerciseId: string;
    score: number;
    exact: boolean;
    tierRank: number;
    idx: number;
  }[] = [];

  library.forEach((exercise, idx) => {
    const { score, exact } = scoreExerciseSimilarity(norm, equipmentTags, exercise);
    scored.push({
      exerciseId: exercise.id,
      score,
      exact,
      tierRank: exercise.tier === 'default' ? 0 : 1,
      idx,
    });
  });

  scored.sort(
    (a, b) =>
      Number(b.exact) - Number(a.exact) ||
      b.score - a.score ||
      a.tierRank - b.tierRank ||
      a.idx - b.idx,
  );

  const candidates: MatchCandidate[] = scored
    .filter((s) => s.score >= CANDIDATE_THRESHOLD)
    .slice(0, MAX_CANDIDATES)
    .map((s) => ({ exerciseId: s.exerciseId, score: s.score }));

  if (remembered) {
    return { status: 'remembered', exerciseId: remembered.exerciseId, candidates };
  }

  const top = scored[0];
  if (top?.exact) {
    return { status: 'matched', exerciseId: top.exerciseId, candidates };
  }
  if (top && top.score >= GUESS_THRESHOLD) {
    return { status: 'guess', exerciseId: top.exerciseId, candidates };
  }
  return { status: 'new', candidates };
}
