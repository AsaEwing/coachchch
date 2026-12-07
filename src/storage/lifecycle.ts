// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { CURRENT_SCHEMA_VERSION } from '../domain/schema/project';
import type { CoachchchDB } from './db';

export const SCHEMA_VERSION_KEY = 'schemaVersion';

export type DbGuardStatus =
  | { kind: 'ok' }
  | { kind: 'blocked' }
  | { kind: 'versionchange' }
  | { kind: 'too_new'; storedVersion: number | null };

export interface DbLifecycleHandlers {
  onBlocked?: () => void;
  onUnblocked?: () => void;
  onVersionChange?: (ev: IDBVersionChangeEvent) => void;
}

function hasErrorName(err: unknown, target: string): boolean {
  let cur: unknown = err;
  for (let depth = 0; depth < 6 && cur && typeof cur === 'object'; depth += 1) {
    const named = cur as { name?: unknown; inner?: unknown };
    if (named.name === target) return true;
    cur = named.inner;
  }
  return false;
}

/** True when Dexie/IndexedDB rejects because on-disk DB version is higher than this app supports. */
export function isVersionError(err: unknown): boolean {
  return hasErrorName(err, 'VersionError');
}

/** True when Dexie rejects because the connection was intentionally closed (e.g. versionchange/wipe). */
export function isClosedDbError(err: unknown): boolean {
  return hasErrorName(err, 'DatabaseClosedError');
}

/**
 * Checks on-disk logical schema version (and IndexedDB version via open/get).
 * Never downgrades a higher stored version; stamps current version when missing or older.
 */
export async function checkAndStampSchemaVersion(
  db: CoachchchDB,
  currentVersion: number = CURRENT_SCHEMA_VERSION,
): Promise<DbGuardStatus> {
  try {
    const existing = await db.kv.get(SCHEMA_VERSION_KEY);
    if (typeof existing?.value === 'number') {
      if (existing.value > currentVersion) {
        return { kind: 'too_new', storedVersion: existing.value };
      }
      if (existing.value === currentVersion) {
        return { kind: 'ok' };
      }
    } else {
      // Fallback only when kv.schemaVersion is absent: catch a future DB opened silently by Dexie 4
      // without falsely locking out users whose native version was auto-incremented by Dexie SchemaDiff.
      const nativeVersion = db.backendDB()?.version;
      const maxSupportedNative = Math.round(db.verno * 10);
      if (typeof nativeVersion === 'number' && nativeVersion > maxSupportedNative) {
        return { kind: 'too_new', storedVersion: null };
      }
    }
    return await db.transaction('rw', db.kv, async () => {
      const row = await db.kv.get(SCHEMA_VERSION_KEY);
      if (typeof row?.value === 'number' && row.value > currentVersion) {
        return { kind: 'too_new', storedVersion: row.value } as const;
      }
      await db.kv.put({ key: SCHEMA_VERSION_KEY, value: currentVersion });
      return { kind: 'ok' } as const;
    });
  } catch (err) {
    if (isVersionError(err)) {
      return { kind: 'too_new', storedVersion: null };
    }
    throw err;
  }
}

/**
 * Subscribes to Dexie upgrade lifecycle events:
 * - `versionchange`: closes DB immediately (disabling auto-reopen) so the upgrading tab proceeds.
 * - `blocked`: notifies UI to ask the user to close other tabs.
 * - `ready`: notifies UI that open/upgrade succeeded (clears blocked state).
 */
export function attachDbLifecycle(db: CoachchchDB, handlers: DbLifecycleHandlers): () => void {
  const onBlocked = () => {
    handlers.onBlocked?.();
  };
  const onReady = () => {
    handlers.onUnblocked?.();
  };
  const onVersionChange = (ev: IDBVersionChangeEvent) => {
    db.close({ disableAutoOpen: true });
    handlers.onVersionChange?.(ev);
  };

  db.on('blocked', onBlocked);
  db.on('ready', onReady, true);
  db.on('versionchange', onVersionChange);

  return () => {
    db.on('blocked').unsubscribe(onBlocked);
    db.on('ready').unsubscribe(onReady);
    db.on('versionchange').unsubscribe(onVersionChange);
  };
}
