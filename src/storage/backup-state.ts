// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { SNOOZE_HOURS, type BackupState } from '../domain/backup';
import type { CoachchchDB } from './db';

const KEY = 'backup';

interface StoredBackupState {
  lastExportAt: string | null;
  changedIds: string[];
  dirtySince: string | null;
  snoozedUntil: string | null;
  firstPromptShown: boolean;
}

const EMPTY: StoredBackupState = {
  lastExportAt: null,
  changedIds: [],
  dirtySince: null,
  snoozedUntil: null,
  firstPromptShown: false,
};

async function read(db: CoachchchDB): Promise<StoredBackupState> {
  const row = await db.kv.get(KEY);
  return { ...EMPTY, ...(row?.value as Partial<StoredBackupState> | undefined) };
}

async function update(
  db: CoachchchDB,
  fn: (s: StoredBackupState) => StoredBackupState,
): Promise<void> {
  await db.transaction('rw', db.kv, async () => {
    await db.kv.put({ key: KEY, value: fn(await read(db)) });
  });
}

export async function getBackupState(db: CoachchchDB): Promise<BackupState> {
  const s = await read(db);
  return {
    lastExportAt: s.lastExportAt,
    changedCount: s.changedIds.length,
    dirtySince: s.dirtySince,
    snoozedUntil: s.snoozedUntil,
    firstPromptShown: s.firstPromptShown,
  };
}

/** Record that an entity (e.g. `trainees:<id>`) changed; each key counts once. */
export async function markChanged(db: CoachchchDB, keys: string[], now: Date): Promise<void> {
  if (keys.length === 0) return;
  await update(db, (s) => ({
    ...s,
    changedIds: [...new Set([...s.changedIds, ...keys])],
    dirtySince: s.dirtySince ?? now.toISOString(),
  }));
}

/** Call only after the export file was actually saved or shared. */
export async function markExported(db: CoachchchDB, at: Date | string): Promise<void> {
  const iso = typeof at === 'string' ? at : at.toISOString();
  await update(db, (s) => ({ ...s, lastExportAt: iso, changedIds: [], dirtySince: null }));
}

/** "Remind me later": hide the overdue banner for 24 hours. */
export async function snoozeBackupReminder(db: CoachchchDB, now: Date): Promise<void> {
  const until = new Date(now.getTime() + SNOOZE_HOURS * 3_600_000).toISOString();
  await update(db, (s) => ({ ...s, snoozedUntil: until }));
}

export async function markFirstPromptShown(db: CoachchchDB): Promise<void> {
  await update(db, (s) => ({ ...s, firstPromptShown: true }));
}
