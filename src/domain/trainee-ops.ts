// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { normalizeForSearch } from './library';
import type { Session } from './schema/session';
import type { Trainee } from './schema/trainee';
import type { Weight } from './units';

/** Set (or clear, with null) the bodyweight recorded on a date (§5.1 ST-2). */
export function upsertBodyweight<T extends Pick<Trainee, 'bodyMetrics'>>(
  trainee: T,
  date: string,
  weight: Weight | null,
): T {
  const existing = trainee.bodyMetrics.find((m) => m.date === date);
  let bodyMetrics = trainee.bodyMetrics.filter((m) => m.date !== date);
  if (weight) {
    bodyMetrics = [...bodyMetrics, { ...existing, date, bodyweight: weight }];
  } else if (existing && existing.bodyFatPct != null) {
    bodyMetrics = [...bodyMetrics, { ...existing, bodyweight: null }];
  }
  return { ...trainee, bodyMetrics: bodyMetrics.sort((a, b) => a.date.localeCompare(b.date)) };
}

export function latestBodyweight(
  trainee: Pick<Trainee, 'bodyMetrics'>,
): { date: string; weight: Weight } | null {
  let best: { date: string; weight: Weight } | null = null;
  for (const m of trainee.bodyMetrics) {
    if (m.bodyweight && (!best || m.date > best.date))
      best = { date: m.date, weight: m.bodyweight };
  }
  return best;
}

/** Latest session date per trainee (deleted sessions ignored). */
export function lastSessionDates(sessions: readonly Session[]): Map<string, string> {
  const result = new Map<string, string>();
  for (const s of sessions) {
    if (s.deletedAt) continue;
    const prev = result.get(s.traineeId);
    if (!prev || s.date > prev) result.set(s.traineeId, s.date);
  }
  return result;
}

/** Filter by nickname and sort by most recent training, then nickname (§5.1 ST-3). */
export function filterAndSortTrainees(
  trainees: readonly Trainee[],
  lastDates: ReadonlyMap<string, string>,
  query = '',
): Trainee[] {
  const q = normalizeForSearch(query);
  return trainees
    .filter((t) => !q || normalizeForSearch(t.nickname).includes(q))
    .sort((a, b) => {
      const da = lastDates.get(a.id) ?? '';
      const db = lastDates.get(b.id) ?? '';
      return db.localeCompare(da) || a.nickname.localeCompare(b.nickname);
    });
}
