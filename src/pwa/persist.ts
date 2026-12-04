// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export type PersistResult = 'granted' | 'denied' | 'unsupported';

/** Ask the browser not to evict our data (§6.3); the settings page shows the result. */
export async function requestPersistentStorage(
  storage: StorageManager | undefined = navigator.storage,
): Promise<PersistResult> {
  if (!storage?.persist) return 'unsupported';
  try {
    if (await storage.persisted?.()) return 'granted';
    return (await storage.persist()) ? 'granted' : 'denied';
  } catch {
    return 'denied';
  }
}
