// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export interface SwUpdateSnapshot {
  updateAvailable: boolean;
  updating: boolean;
}

type Listener = () => void;

const listeners = new Set<Listener>();
let snapshot: SwUpdateSnapshot = { updateAvailable: false, updating: false };
let applyHandler: (() => Promise<void>) | null = null;
let checkHandler: (() => Promise<void>) | null = null;

function emit() {
  for (const fn of listeners) fn();
}

export function subscribeSwUpdate(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getSwUpdateSnapshot(): SwUpdateSnapshot {
  return snapshot;
}

export function markSwUpdateAvailable(): void {
  if (snapshot.updateAvailable) return;
  snapshot = { ...snapshot, updateAvailable: true };
  emit();
}

export function setSwUpdateHandlers(handlers: {
  apply?: (() => Promise<void>) | null;
  check?: (() => Promise<void>) | null;
}): void {
  if ('apply' in handlers) applyHandler = handlers.apply ?? null;
  if ('check' in handlers) checkHandler = handlers.check ?? null;
}

/** Triggers the waiting Service Worker to activate and reload the page. */
export async function applySwUpdate(
  reload: () => void = () => window.location.reload(),
): Promise<void> {
  snapshot = { ...snapshot, updating: true };
  emit();
  try {
    if (applyHandler) {
      await applyHandler();
    } else {
      reload();
    }
  } catch {
    reload();
  }
}

/** Checks for a newer Service Worker registration (best-effort, offline safe). */
export async function checkForSwUpdate(): Promise<void> {
  if (!checkHandler) return;
  try {
    await checkHandler();
  } catch {
    // Offline or transient network error — ignore safely.
  }
}

/** Resets module state between unit tests. */
export function resetSwUpdateStore(): void {
  snapshot = { updateAvailable: false, updating: false };
  applyHandler = null;
  checkHandler = null;
  emit();
}
