// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { Session } from '../schema/session';
import type { ParsedWorkout } from './types';

function normalizeTitle(title: string): string {
  return title.trim().toLowerCase();
}

/**
 * Detect a possible duplicate session for the same trainee on the same date with the same title
 * (trimmed, case-insensitive). Live sessions only.
 */
export function findDuplicate(
  traineeSessions: readonly Session[],
  parsed: Pick<ParsedWorkout, 'title' | 'date'>,
  fallbackDate?: string,
): Session | null {
  const targetDate = parsed.date ?? fallbackDate;
  const targetTitle = normalizeTitle(parsed.title);
  if (!targetDate || !targetTitle) return null;

  for (const session of traineeSessions) {
    if (session.deletedAt) continue;
    if (session.date !== targetDate) continue;
    if (normalizeTitle(session.title ?? '') === targetTitle) {
      return session;
    }
  }
  return null;
}
