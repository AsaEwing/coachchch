// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_SETTINGS } from '../domain/schema/settings';
import { makeImportAlias, makeSession, makeTrainee } from '../domain/test-fixtures';
import { CoachchchDB } from './db';
import { makeProgram, setup } from './test-helpers';
import {
  CLEARABLE_LOCAL_STORAGE_KEYS,
  subscribeWipeBroadcast,
  WIPE_CHANNEL_NAME,
  wipeAllData,
  type BroadcastLike,
} from './wipe';

function makeMemoryStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map<string, string>(Object.entries(initial));
  return {
    get length() {
      return map.size;
    },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: (k: string) => {
      map.delete(k);
    },
    clear: () => {
      map.clear();
    },
  };
}

function makeMockChannel() {
  const listeners = new Set<(ev: MessageEvent) => void>();
  const posted: unknown[] = [];
  let closed = false;
  const channel: BroadcastLike = {
    postMessage: (msg) => {
      posted.push(msg);
      for (const fn of listeners) fn({ data: msg } as MessageEvent);
    },
    close: () => {
      closed = true;
    },
    addEventListener: (_type, fn) => {
      listeners.add(fn);
    },
    removeEventListener: (_type, fn) => {
      listeners.delete(fn);
    },
  };
  return { channel, posted, isClosed: () => closed, listenerCount: () => listeners.size };
}

describe('wipeAllData', () => {
  it('deletes IndexedDB, clears coachchch.* local/sessionStorage, unregisters SWs, deletes caches, and broadcasts', async () => {
    const { db, repo } = setup();
    const dbName = db.name;
    const trainee = await repo.save('trainees', makeTrainee({ nickname: '清空小明' }));
    await repo.save('programs', makeProgram(trainee.id));
    await repo.save('sessions', makeSession(trainee.id, '2026-12-06', []));
    await repo.save('importAliases', makeImportAlias());
    await db.kv.put({
      key: 'unmatchedImportNames',
      value: [
        {
          source: 'hevy',
          name: '神秘動作',
          outcome: 'skipped',
          recordedAt: '2026-12-06T00:00:00Z',
        },
      ],
    });
    await db.kv.put({ key: 'customExerciseOrigins', value: { 'custom:1': 'hevy' } });
    await repo.setAutoProgression(false);
    await repo.saveSettings({ ...DEFAULT_SETTINGS, mode: 'solo', ownerName: '清空小明' });
    await repo.setSoloTraineeId(trainee.id);

    const local = makeMemoryStorage({
      'coachchch.theme': 'light',
      'coachchch.palette': 'shusha',
      'coachchch.locale': 'en',
      'coachchch.iosInstallDismissed': '1',
      'coachchch.extra': 'x',
      unrelated: 'keep',
    });
    const session = makeMemoryStorage({
      'coachchch.rest.abc': '{"endsAt":123}',
      otherSession: 'keep',
    });

    const unregisterOk = vi.fn().mockResolvedValue(true);
    const unregisterFalse = vi.fn().mockResolvedValue(false);
    const serviceWorker = {
      getRegistrations: vi
        .fn()
        .mockResolvedValue([
          { unregister: unregisterOk },
          { unregister: unregisterFalse },
        ] as unknown as readonly ServiceWorkerRegistration[]),
    };

    const deleted = new Set<string>();
    const caches = {
      keys: vi.fn().mockResolvedValue(['workbox-precache-v2', 'runtime-v1']),
      delete: vi.fn().mockImplementation(async (name: string) => {
        if (name === 'workbox-precache-v2') {
          deleted.add(name);
          return true;
        }
        return false;
      }),
    };

    const bus = makeMockChannel();
    const siblingEvents: string[] = [];
    const selfEvents: string[] = [];
    const unsubSibling = subscribeWipeBroadcast(
      {
        onWipeStart: () => siblingEvents.push('start'),
        onWipeComplete: () => siblingEvents.push('complete'),
      },
      () => bus.channel,
      'tab-sibling',
    );
    const unsubSelf = subscribeWipeBroadcast(
      {
        onWipeStart: () => selfEvents.push('start'),
        onWipeComplete: () => selfEvents.push('complete'),
      },
      () => bus.channel,
      'tab-initiator',
    );

    const res = await wipeAllData(db, {
      localStorage: local,
      sessionStorage: session,
      serviceWorker,
      caches,
      sourceId: 'tab-initiator',
      createChannel: (name) => {
        expect(name).toBe(WIPE_CHANNEL_NAME);
        return bus.channel;
      },
    });
    unsubSibling();
    unsubSelf();

    expect(siblingEvents).toEqual(['start', 'complete']);
    expect(selfEvents).toEqual([]);
    expect(bus.posted).toEqual([
      { type: 'wipe-start', source: 'tab-initiator' },
      { type: 'wipe-complete', source: 'tab-initiator' },
    ]);
    expect(bus.isClosed()).toBe(true);
    expect(bus.listenerCount()).toBe(0);

    for (const key of CLEARABLE_LOCAL_STORAGE_KEYS) {
      expect(local.getItem(key)).toBeNull();
    }
    expect(local.getItem('coachchch.extra')).toBeNull();
    expect(local.getItem('unrelated')).toBe('keep');
    expect(session.getItem('coachchch.rest.abc')).toBeNull();
    expect(session.getItem('otherSession')).toBe('keep');

    expect(res.clearedLocalKeys).toHaveLength(5);
    expect(res.clearedSessionKeys).toEqual(['coachchch.rest.abc']);
    expect(res.unregisteredWorkers).toBe(1);
    expect(res.deletedCaches).toEqual(['workbox-precache-v2']);
    expect(deleted.has('workbox-precache-v2')).toBe(true);

    // Reopening a fresh DB with the same name must have 0 rows in every table
    const reopened = new CoachchchDB(dbName);
    try {
      expect(await reopened.trainees.count()).toBe(0);
      expect(await reopened.programs.count()).toBe(0);
      expect(await reopened.sessions.count()).toBe(0);
      expect(await reopened.equipmentProfiles.count()).toBe(0);
      expect(await reopened.customExercises.count()).toBe(0);
      expect(await reopened.importAliases.count()).toBe(0);
      expect(await reopened.kv.count()).toBe(0);
    } finally {
      reopened.close();
      await reopened.delete();
    }
  });

  it('handles missing browser APIs and throwing storage/SW/cache/channel cleanly', async () => {
    const { db: db1 } = setup();
    const resNull = await wipeAllData(db1, {
      localStorage: null,
      sessionStorage: null,
      serviceWorker: null,
      caches: null,
      createChannel: () => null,
    });
    expect(resNull).toEqual({
      clearedLocalKeys: [],
      clearedSessionKeys: [],
      unregisteredWorkers: 0,
      deletedCaches: [],
    });

    const { db: db2 } = setup();
    const brokenStorage = {
      get length(): number {
        throw new Error('blocked');
      },
      key: () => null,
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => undefined,
      removeItem: () => undefined,
      clear: () => undefined,
    } as Storage;
    const brokenChannel: BroadcastLike = {
      postMessage: () => {
        throw new Error('post failed');
      },
      close: () => {
        throw new Error('close failed');
      },
    };
    const resErr1 = await wipeAllData(db2, {
      localStorage: brokenStorage,
      sessionStorage: brokenStorage,
      serviceWorker: {
        getRegistrations: vi.fn().mockRejectedValue(new Error('sw failed')),
      },
      caches: {
        keys: vi.fn().mockRejectedValue(new Error('caches failed')),
        delete: vi.fn(),
      },
      createChannel: () => brokenChannel,
    });
    expect(resErr1.unregisteredWorkers).toBe(0);
    expect(resErr1.deletedCaches).toEqual([]);

    const { db: db3 } = setup();
    const resErr2 = await wipeAllData(db3, {
      localStorage: null,
      sessionStorage: null,
      serviceWorker: {
        getRegistrations: vi.fn().mockResolvedValue([
          {
            unregister: vi.fn().mockRejectedValue(new Error('unregister failed')),
          },
        ] as unknown as readonly ServiceWorkerRegistration[]),
      },
      caches: {
        keys: vi.fn().mockResolvedValue(['c1']),
        delete: vi.fn().mockRejectedValue(new Error('delete failed')),
      },
      createChannel: () => null,
    });
    expect(resErr2.unregisteredWorkers).toBe(0);
    expect(resErr2.deletedCaches).toEqual([]);
  });

  it('uses default globals when env is omitted and tolerates missing/throwing BroadcastChannel', async () => {
    const { db } = setup();
    localStorage.setItem('coachchch.theme', 'dark');
    sessionStorage.setItem('coachchch.rest.test', '1');

    // Test default BroadcastChannel constructor path (available or throwing)
    const origBC = globalThis.BroadcastChannel;
    try {
      // Case 1: BroadcastChannel undefined
      // @ts-expect-error testing missing global
      delete globalThis.BroadcastChannel;
      const noopUnsub = subscribeWipeBroadcast({});
      noopUnsub();
      const res = await wipeAllData(db);
      expect(res.clearedLocalKeys).toContain('coachchch.theme');
      expect(res.clearedSessionKeys).toContain('coachchch.rest.test');

      // Case 2: BroadcastChannel constructor throws
      globalThis.BroadcastChannel = class {
        constructor() {
          throw new Error('disallowed');
        }
      } as unknown as typeof BroadcastChannel;
      const noopUnsub2 = subscribeWipeBroadcast({});
      noopUnsub2();

      // Case 3: BroadcastChannel works with unknown message + close throws
      let savedListener: ((ev: MessageEvent) => void) | undefined;
      globalThis.BroadcastChannel = class {
        addEventListener(_t: string, fn: (ev: MessageEvent) => void) {
          savedListener = fn;
        }
        removeEventListener() {}
        postMessage() {}
        close() {
          throw new Error('already closed');
        }
      } as unknown as typeof BroadcastChannel;
      const unsub3 = subscribeWipeBroadcast({});
      savedListener?.({ data: { type: 'other' } } as MessageEvent);
      savedListener?.({ data: null } as MessageEvent);
      expect(() => unsub3()).not.toThrow();
    } finally {
      globalThis.BroadcastChannel = origBC;
    }

    // Also cover missing localStorage / sessionStorage / navigator / caches globals
    const { db: db2 } = setup();
    const origLocal = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const origSession = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage');
    const origNav = Object.getOwnPropertyDescriptor(globalThis, 'navigator');
    const origCaches = Object.getOwnPropertyDescriptor(globalThis, 'caches');
    try {
      Object.defineProperty(globalThis, 'localStorage', { value: undefined, configurable: true });
      Object.defineProperty(globalThis, 'sessionStorage', {
        value: undefined,
        configurable: true,
      });
      Object.defineProperty(globalThis, 'navigator', { value: undefined, configurable: true });
      Object.defineProperty(globalThis, 'caches', { value: undefined, configurable: true });
      const res2 = await wipeAllData(db2, { createChannel: () => null });
      expect(res2.clearedLocalKeys).toEqual([]);

      // And defined global caches / navigator.serviceWorker when env omits them
      const { db: db3 } = setup();
      Object.defineProperty(globalThis, 'caches', {
        value: { keys: vi.fn().mockResolvedValue([]), delete: vi.fn() },
        configurable: true,
      });
      Object.defineProperty(globalThis, 'navigator', {
        value: { serviceWorker: { getRegistrations: vi.fn().mockResolvedValue([]) } },
        configurable: true,
      });
      const res3 = await wipeAllData(db3, { createChannel: () => null });
      expect(res3.deletedCaches).toEqual([]);
      expect(res3.unregisteredWorkers).toBe(0);
    } finally {
      if (origLocal) Object.defineProperty(globalThis, 'localStorage', origLocal);
      if (origSession) Object.defineProperty(globalThis, 'sessionStorage', origSession);
      if (origNav) Object.defineProperty(globalThis, 'navigator', origNav);
      if (origCaches) Object.defineProperty(globalThis, 'caches', origCaches);
      else Reflect.deleteProperty(globalThis, 'caches');
    }
  });
});
