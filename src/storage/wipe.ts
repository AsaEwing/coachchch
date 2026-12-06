// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { uuidv7 } from '../domain/ids';
import type { CoachchchDB } from './db';

export const WIPE_CHANNEL_NAME = 'coachchch:lifecycle';
export const STORAGE_KEY_PREFIX = 'coachchch.';
const TAB_ID = uuidv7();

/** All known localStorage keys managed by coachchch (cleared along with any coachchch.* key). */
export const CLEARABLE_LOCAL_STORAGE_KEYS = [
  'coachchch.theme',
  'coachchch.palette',
  'coachchch.locale',
  'coachchch.iosInstallDismissed',
] as const;

export type WipeBroadcastMessage =
  { type: 'wipe-start'; source: string } | { type: 'wipe-complete'; source: string };

export interface BroadcastLike {
  postMessage(message: unknown): void;
  close(): void;
  addEventListener?(type: 'message', listener: (ev: MessageEvent) => void): void;
  removeEventListener?(type: 'message', listener: (ev: MessageEvent) => void): void;
}

export interface WipeEnvironment {
  localStorage?: Storage | null;
  sessionStorage?: Storage | null;
  serviceWorker?: Pick<ServiceWorkerContainer, 'getRegistrations'> | null;
  caches?: Pick<CacheStorage, 'keys' | 'delete'> | null;
  createChannel?: (name: string) => BroadcastLike | null;
  sourceId?: string;
}

export interface WipeResult {
  clearedLocalKeys: string[];
  clearedSessionKeys: string[];
  unregisteredWorkers: number;
  deletedCaches: string[];
}

function defaultCreateChannel(name: string): BroadcastLike | null {
  if (typeof BroadcastChannel === 'undefined') return null;
  try {
    return new BroadcastChannel(name);
  } catch {
    return null;
  }
}

function clearPrefixedStorage(
  storage: Storage | null | undefined,
  explicitKeys: readonly string[],
): string[] {
  if (!storage) return [];
  const toRemove = new Set<string>(explicitKeys);
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && key.startsWith(STORAGE_KEY_PREFIX)) {
        toRemove.add(key);
      }
    }
  } catch {
    // Ignore enumeration errors; still attempt explicit keys.
  }

  const removed: string[] = [];
  for (const key of toRemove) {
    try {
      if (storage.getItem(key) !== null) {
        storage.removeItem(key);
        removed.push(key);
      }
    } catch {
      // Ignore individual removal failures.
    }
  }
  return removed;
}

/**
 * Wipe all on-device app state:
 * 1. Notify other tabs (`wipe-start`) so they close DB connections and stop writes.
 * 2. Close & delete the IndexedDB database (all 6 tables + kv).
 * 3. Clear all `coachchch.*` localStorage & sessionStorage entries.
 * 4. Unregister all Service Workers and delete all Cache Storage entries.
 * 5. Notify other tabs (`wipe-complete`) so they perform a full reload to `/`.
 */
export async function wipeAllData(db: CoachchchDB, env: WipeEnvironment = {}): Promise<WipeResult> {
  const local =
    env.localStorage !== undefined
      ? env.localStorage
      : typeof localStorage === 'undefined'
        ? null
        : localStorage;
  const session =
    env.sessionStorage !== undefined
      ? env.sessionStorage
      : typeof sessionStorage === 'undefined'
        ? null
        : sessionStorage;
  const sw =
    env.serviceWorker !== undefined
      ? env.serviceWorker
      : typeof navigator === 'undefined'
        ? null
        : (navigator.serviceWorker ?? null);
  const cacheStorage =
    env.caches !== undefined ? env.caches : typeof caches === 'undefined' ? null : caches;
  const channel = (env.createChannel ?? defaultCreateChannel)(WIPE_CHANNEL_NAME);
  const source = env.sourceId ?? TAB_ID;

  const post = (type: WipeBroadcastMessage['type']) => {
    try {
      channel?.postMessage({ type, source } satisfies WipeBroadcastMessage);
    } catch {
      // Ignore broadcast failures.
    }
  };

  try {
    post('wipe-start');

    // Close with disableAutoOpen so this tab cannot reopen or write stale data during deletion.
    db.close({ disableAutoOpen: true });
    await db.delete();

    const clearedLocalKeys = clearPrefixedStorage(local, CLEARABLE_LOCAL_STORAGE_KEYS);
    const clearedSessionKeys = clearPrefixedStorage(session, []);

    let unregisteredWorkers = 0;
    if (sw) {
      try {
        const regs = await sw.getRegistrations();
        await Promise.all(
          regs.map(async (reg) => {
            try {
              if (await reg.unregister()) unregisteredWorkers += 1;
            } catch {
              // Ignore per-registration failure.
            }
          }),
        );
      } catch {
        // Ignore ServiceWorker lookup failure.
      }
    }

    const deletedCaches: string[] = [];
    if (cacheStorage) {
      try {
        const names = await cacheStorage.keys();
        await Promise.all(
          names.map(async (name) => {
            try {
              if (await cacheStorage.delete(name)) deletedCaches.push(name);
            } catch {
              // Ignore per-cache deletion failure.
            }
          }),
        );
      } catch {
        // Ignore CacheStorage lookup failure.
      }
    }

    post('wipe-complete');
    return { clearedLocalKeys, clearedSessionKeys, unregisteredWorkers, deletedCaches };
  } finally {
    try {
      channel?.close();
    } catch {
      // Ignore close failure.
    }
  }
}

export interface WipeBroadcastHandlers {
  onWipeStart?: () => void;
  onWipeComplete?: () => void;
}

/**
 * Subscribe to cross-tab wipe notifications so sibling tabs close IndexedDB on `wipe-start`
 * (preventing stale write-backs and unblocking deletion) and reload on `wipe-complete`.
 * Ignores broadcasts sent by this same tab to avoid duplicate navigations.
 */
export function subscribeWipeBroadcast(
  handlers: WipeBroadcastHandlers,
  createChannel: (name: string) => BroadcastLike | null = defaultCreateChannel,
  selfId: string = TAB_ID,
): () => void {
  const channel = createChannel(WIPE_CHANNEL_NAME);
  if (!channel || !channel.addEventListener) return () => undefined;

  const listener = (ev: MessageEvent) => {
    const data = ev.data as Partial<WipeBroadcastMessage> | null | undefined;
    if (data?.source === selfId) return;
    if (data?.type === 'wipe-start') {
      handlers.onWipeStart?.();
    } else if (data?.type === 'wipe-complete') {
      handlers.onWipeComplete?.();
    }
  };
  channel.addEventListener('message', listener);

  return () => {
    channel.removeEventListener?.('message', listener);
    try {
      channel.close();
    } catch {
      // Ignore close failure.
    }
  };
}
