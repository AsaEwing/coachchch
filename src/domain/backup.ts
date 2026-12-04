// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { daysBetween } from './dates';

/** Completed sessions that trigger the one-time "make your first backup" prompt (§6.4). */
export const FIRST_BACKUP_SESSIONS = 3;
export const SNOOZE_HOURS = 24;

export interface BackupState {
  lastExportAt: string | null;
  /** Distinct entities added or changed since the last export. */
  changedCount: number;
  /** When the first unexported change happened. */
  dirtySince: string | null;
  snoozedUntil: string | null;
  firstPromptShown: boolean;
}

export type BackupReminder =
  { kind: 'none' } | { kind: 'first' } | { kind: 'overdue'; days: number; changes: number };

export function backupReminder(
  state: BackupState,
  context: { reminderDays: number | null; completedSessions: number; now: Date },
): BackupReminder {
  const { reminderDays, completedSessions, now } = context;
  if (
    !state.firstPromptShown &&
    state.lastExportAt === null &&
    completedSessions >= FIRST_BACKUP_SESSIONS
  ) {
    return { kind: 'first' };
  }
  if (reminderDays === null || state.changedCount === 0) return { kind: 'none' };
  if (state.snoozedUntil && now < new Date(state.snoozedUntil)) return { kind: 'none' };
  const since = state.lastExportAt ?? state.dirtySince;
  if (!since) return { kind: 'none' };
  const elapsed = daysBetween(since, now);
  if (elapsed <= reminderDays) return { kind: 'none' };
  return { kind: 'overdue', days: Math.floor(elapsed), changes: state.changedCount };
}
