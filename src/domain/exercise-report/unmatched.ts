// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { normalizeExerciseName } from '../text-import/match';
import type { UnmatchedImportRecord } from './types';

export const MAX_UNMATCHED_NAMES = 200;

function unmatchedKey(record: Pick<UnmatchedImportRecord, 'source' | 'name'>): string {
  const norm = normalizeExerciseName(record.name);
  return `${record.source}:${norm}`;
}

/**
 * Merges incoming unmatched import names into the existing device-local list.
 * Deduplicates by `(source, normalizedName)` keeping the latest entry, and caps length at `limit` (FIFO eviction).
 */
export function mergeUnmatchedRecords(
  existing: readonly UnmatchedImportRecord[],
  incoming: readonly UnmatchedImportRecord[],
  limit: number = MAX_UNMATCHED_NAMES,
): UnmatchedImportRecord[] {
  const ordered = new Map<string, UnmatchedImportRecord>();
  for (const rec of existing) {
    const trimmed = rec.name.trim();
    if (!trimmed) continue;
    const key = unmatchedKey({ source: rec.source, name: trimmed });
    ordered.delete(key);
    ordered.set(key, { ...rec, name: trimmed });
  }
  for (const rec of incoming) {
    const trimmed = rec.name.trim();
    if (!trimmed) continue;
    const key = unmatchedKey({ source: rec.source, name: trimmed });
    ordered.delete(key);
    ordered.set(key, { ...rec, name: trimmed });
  }
  const all = [...ordered.values()];
  if (all.length <= limit) return all;
  return all.slice(all.length - limit);
}
