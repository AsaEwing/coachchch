// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it, vi } from 'vitest';
import { CURRENT_SCHEMA_VERSION } from '../domain/schema/project';
import {
  attachDbLifecycle,
  checkAndStampSchemaVersion,
  isClosedDbError,
  isVersionError,
  SCHEMA_VERSION_KEY,
} from './lifecycle';
import { setup } from './test-helpers';

describe('isVersionError & isClosedDbError', () => {
  it('recognizes direct, wrapped, and multi-level Dexie VersionError and DatabaseClosedError', () => {
    const direct = new Error('version mismatch');
    direct.name = 'VersionError';
    expect(isVersionError(direct)).toBe(true);
    expect(isClosedDbError(direct)).toBe(false);

    const wrapped = Object.assign(new Error('closed'), {
      name: 'DatabaseClosedError',
      inner: { name: 'OpenFailedError', inner: { name: 'VersionError' } },
    });
    expect(isVersionError(wrapped)).toBe(true);
    expect(isClosedDbError(wrapped)).toBe(true);

    expect(isVersionError(new Error('other'))).toBe(false);
    expect(isVersionError(null)).toBe(false);
    expect(isVersionError('VersionError')).toBe(false);
    expect(isClosedDbError(null)).toBe(false);
  });
});

describe('checkAndStampSchemaVersion', () => {
  it('stamps current version on fresh DB and leaves it untouched when already equal', async () => {
    const { db } = setup();
    try {
      expect(await checkAndStampSchemaVersion(db)).toEqual({ kind: 'ok' });
      expect((await db.kv.get(SCHEMA_VERSION_KEY))?.value).toBe(CURRENT_SCHEMA_VERSION);
      // Calling again when already equal returns ok without error
      expect(await checkAndStampSchemaVersion(db)).toEqual({ kind: 'ok' });
    } finally {
      await db.delete();
    }
  });

  it('upgrades an older stored schemaVersion to currentVersion', async () => {
    const { db } = setup();
    try {
      await db.kv.put({ key: SCHEMA_VERSION_KEY, value: 1 });
      expect(await checkAndStampSchemaVersion(db, 3)).toEqual({ kind: 'ok' });
      expect((await db.kv.get(SCHEMA_VERSION_KEY))?.value).toBe(3);
    } finally {
      await db.delete();
    }
  });

  it('returns too_new without downgrading when stored schemaVersion exceeds currentVersion', async () => {
    const { db } = setup();
    try {
      await db.kv.put({ key: SCHEMA_VERSION_KEY, value: 99 });
      expect(await checkAndStampSchemaVersion(db, 3)).toEqual({
        kind: 'too_new',
        storedVersion: 99,
      });
      expect((await db.kv.get(SCHEMA_VERSION_KEY))?.value).toBe(99);

      // Also cover the TOCTOU path where another tab writes a newer version before the rw transaction reads.
      const origGet = db.kv.get.bind(db.kv);
      const getSpy = vi.spyOn(db.kv, 'get').mockResolvedValueOnce(undefined);
      getSpy.mockImplementation((key) => origGet(key));
      expect(await checkAndStampSchemaVersion(db, 3)).toEqual({
        kind: 'too_new',
        storedVersion: 99,
      });
      getSpy.mockRestore();
    } finally {
      await db.delete();
    }
  });

  it('returns too_new when IndexedDB throws VersionError and rethrows other errors', async () => {
    const { db } = setup();
    try {
      const versionErr = Object.assign(new Error('higher version'), { name: 'VersionError' });
      const getSpy = vi.spyOn(db.kv, 'get').mockRejectedValueOnce(versionErr);
      expect(await checkAndStampSchemaVersion(db)).toEqual({
        kind: 'too_new',
        storedVersion: null,
      });

      getSpy.mockRejectedValueOnce(new Error('disk full'));
      await expect(checkAndStampSchemaVersion(db)).rejects.toThrow('disk full');
      getSpy.mockRestore();
    } finally {
      await db.delete();
    }
  });

  it('uses native IndexedDB version only as fallback when kv.schemaVersion is absent', async () => {
    const { db } = setup();
    try {
      await db.open();
      // Simulate Dexie SchemaDiff bumping native version (e.g. 20 -> 21) while kv.schemaVersion is present.
      const bumpedBackend = { version: Math.round(db.verno * 10) + 1 } as IDBDatabase;
      const backendSpy = vi.spyOn(db, 'backendDB').mockReturnValue(bumpedBackend);

      // 1. Native version > verno * 10, AND no kv.schemaVersion -> too_new
      expect(await checkAndStampSchemaVersion(db)).toEqual({
        kind: 'too_new',
        storedVersion: null,
      });

      // 2. Native version > verno * 10, AND kv.schemaVersion === currentVersion -> ok (must NOT lock out!)
      await db.kv.put({ key: SCHEMA_VERSION_KEY, value: CURRENT_SCHEMA_VERSION });
      expect(await checkAndStampSchemaVersion(db)).toEqual({ kind: 'ok' });

      // 3. Native version > verno * 10, AND kv.schemaVersion < currentVersion -> upgrades cleanly to ok
      await db.kv.put({ key: SCHEMA_VERSION_KEY, value: 1 });
      expect(await checkAndStampSchemaVersion(db)).toEqual({ kind: 'ok' });
      expect((await db.kv.get(SCHEMA_VERSION_KEY))?.value).toBe(CURRENT_SCHEMA_VERSION);

      // 4. Native version > verno * 10, AND kv.schemaVersion > currentVersion -> too_new with storedVersion
      await db.kv.put({ key: SCHEMA_VERSION_KEY, value: CURRENT_SCHEMA_VERSION + 1 });
      expect(await checkAndStampSchemaVersion(db)).toEqual({
        kind: 'too_new',
        storedVersion: CURRENT_SCHEMA_VERSION + 1,
      });

      backendSpy.mockRestore();
    } finally {
      await db.delete();
    }
  });
});

describe('attachDbLifecycle', () => {
  it('handles blocked, ready, and versionchange (closing DB with disableAutoOpen) and unsubscribes', async () => {
    const { db } = setup();
    try {
      const onBlocked = vi.fn();
      const onUnblocked = vi.fn();
      const onVersionChange = vi.fn();
      const closeSpy = vi.spyOn(db, 'close');

      const detach = attachDbLifecycle(db, { onBlocked, onUnblocked, onVersionChange });
      await db.open();
      expect(onUnblocked).toHaveBeenCalledTimes(1);

      db.on('blocked').fire({} as Event);
      expect(onBlocked).toHaveBeenCalledTimes(1);

      const ev = { oldVersion: 10, newVersion: 20 } as IDBVersionChangeEvent;
      db.on('versionchange').fire(ev);
      expect(closeSpy).toHaveBeenCalledWith({ disableAutoOpen: true });
      expect(onVersionChange).toHaveBeenCalledWith(ev);

      detach();
      db.on('blocked').fire({} as Event);
      expect(onBlocked).toHaveBeenCalledTimes(1);
    } finally {
      await db.delete();
    }
  });
});
