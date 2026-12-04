// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { requestPersistentStorage } from './persist';

const storage = (over: Partial<StorageManager>) => over as StorageManager;

describe('requestPersistentStorage', () => {
  it('reports unsupported browsers', async () => {
    expect(await requestPersistentStorage(undefined)).toBe('unsupported');
    expect(await requestPersistentStorage(storage({}))).toBe('unsupported');
  });

  it('returns granted when already persisted or newly granted', async () => {
    const already = storage({ persisted: async () => true, persist: async () => false });
    const fresh = storage({ persisted: async () => false, persist: async () => true });
    expect(await requestPersistentStorage(already)).toBe('granted');
    expect(await requestPersistentStorage(fresh)).toBe('granted');
    expect(await requestPersistentStorage(storage({ persist: async () => true }))).toBe('granted');
  });

  it('returns denied when refused or failing', async () => {
    expect(await requestPersistentStorage(storage({ persist: async () => false }))).toBe('denied');
    const failing = storage({
      persist: async () => {
        throw new Error('x');
      },
    });
    expect(await requestPersistentStorage(failing)).toBe('denied');
  });
});
