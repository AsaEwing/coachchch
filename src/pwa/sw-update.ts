// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { decideUpdateAction, parseVersionManifest, type VersionManifest } from './version';

export const DEFAULT_WAIT_FOR_SW_TIMEOUT_MS = 30_000;

export interface SwUpdateSnapshot {
  updateAvailable: boolean;
  updating: boolean;
}

export interface SwUpdateCheckResult {
  hasRegistration: boolean;
  hasWaiting: boolean;
  hasInstalling: boolean;
}

export interface SwRegistrationLike {
  readonly active?: unknown;
  readonly waiting?: unknown;
}

/**
 * Returns true only when a new Service Worker is waiting to replace an already-active worker.
 * During an initial SW installation (active === null), browsers such as Firefox can briefly expose
 * the first worker on `registration.waiting` before it auto-activates; that is NOT an update.
 */
export function hasWaitingSwUpdate(reg: SwRegistrationLike | null | undefined): boolean {
  return Boolean(reg?.waiting && reg?.active && reg.waiting !== reg.active);
}

export type SwWaitOutcome = 'ready' | 'timeout' | 'no-registration';

export type ManualUpdateOutcome =
  | { status: 'up-to-date'; version: string }
  | { status: 'updating'; targetVersion: string | null }
  | { status: 'restart-required'; targetVersion: string | null }
  | { status: 'error' };

export interface ManualUpdateOptions {
  currentVersion?: string;
  versionUrl?: string;
  timeoutMs?: number;
  fetchFn?: typeof fetch;
  reload?: () => void;
  onUpdating?: (targetVersion: string | null) => void;
}

type Listener = () => void;

const listeners = new Set<Listener>();
let snapshot: SwUpdateSnapshot = { updateAvailable: false, updating: false };
let applyHandler: (() => Promise<void>) | null = null;
let checkHandler: (() => Promise<void>) | null = null;
let inspectHandler: (() => Promise<SwUpdateCheckResult>) | null = null;
let waitForWaitingHandler: ((timeoutMs: number) => Promise<SwWaitOutcome>) | null = null;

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
  inspect?: (() => Promise<SwUpdateCheckResult>) | null;
  waitForWaiting?: ((timeoutMs: number) => Promise<SwWaitOutcome>) | null;
}): void {
  if ('apply' in handlers) applyHandler = handlers.apply ?? null;
  if ('check' in handlers) checkHandler = handlers.check ?? null;
  if ('inspect' in handlers) inspectHandler = handlers.inspect ?? null;
  if ('waitForWaiting' in handlers) waitForWaitingHandler = handlers.waitForWaiting ?? null;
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
  try {
    if (checkHandler) {
      await checkHandler();
    } else if (inspectHandler) {
      const result = await inspectHandler();
      if (result.hasWaiting) markSwUpdateAvailable();
    }
  } catch {
    // Offline or transient network error — ignore safely.
  }
}

async function fetchRemoteVersion(
  url: string,
  fetchFn: typeof fetch,
): Promise<{ manifest: VersionManifest | null; failed: boolean }> {
  try {
    const res = await fetchFn(url, { cache: 'no-store' });
    if (!res.ok) return { manifest: null, failed: true };
    const manifest = parseVersionManifest(await res.json());
    return { manifest, failed: manifest === null };
  } catch {
    return { manifest: null, failed: true };
  }
}

/**
 * Manual "Check for updates" flow built on top of the shared PR #6 `sw-update` handlers:
 * - Concurrently fetches `/version.json` (`cache: 'no-store'`) and runs `registration.update()`.
 * - Applies immediately if a waiting SW is present, or waits up to `timeoutMs` for an installing
 *   SW to reach `waiting` before activating and reloading.
 */
export async function runManualUpdateCheck(
  options: ManualUpdateOptions = {},
): Promise<ManualUpdateOutcome> {
  const {
    currentVersion = __APP_VERSION__,
    versionUrl = '/version.json',
    timeoutMs = DEFAULT_WAIT_FOR_SW_TIMEOUT_MS,
    fetchFn = fetch,
    reload,
    onUpdating,
  } = options;

  const inspectPromise: Promise<{ state: SwUpdateCheckResult; failed: boolean }> = (async () => {
    try {
      if (inspectHandler) {
        const state = await inspectHandler();
        return { state, failed: false };
      }
      if (checkHandler) {
        await checkHandler();
      }
      return {
        state: {
          hasRegistration: false,
          hasWaiting: snapshot.updateAvailable,
          hasInstalling: false,
        },
        failed: false,
      };
    } catch {
      return {
        state: {
          hasRegistration: false,
          hasWaiting: snapshot.updateAvailable,
          hasInstalling: false,
        },
        failed: true,
      };
    }
  })();

  const [versionResult, swResult] = await Promise.all([
    fetchRemoteVersion(versionUrl, fetchFn),
    inspectPromise,
  ]);

  const decision = decideUpdateAction({
    currentVersion,
    remote: versionResult.manifest,
    hasWaiting: swResult.state.hasWaiting || snapshot.updateAvailable,
    hasInstalling: swResult.state.hasInstalling,
    fetchFailed: versionResult.failed || swResult.failed,
  });

  if (decision.kind === 'up-to-date') {
    return { status: 'up-to-date', version: decision.version };
  }
  if (decision.kind === 'error') {
    return { status: 'error' };
  }

  onUpdating?.(decision.targetVersion);

  if (decision.kind === 'apply-now') {
    markSwUpdateAvailable();
    await applySwUpdate(reload);
    return { status: 'updating', targetVersion: decision.targetVersion };
  }

  if (!swResult.state.hasRegistration || !waitForWaitingHandler) {
    await applySwUpdate(reload);
    return { status: 'updating', targetVersion: decision.targetVersion };
  }

  let waitOutcome: SwWaitOutcome;
  try {
    waitOutcome = await waitForWaitingHandler(timeoutMs);
  } catch {
    waitOutcome = 'timeout';
  }

  if (waitOutcome === 'timeout') {
    return { status: 'restart-required', targetVersion: decision.targetVersion };
  }

  markSwUpdateAvailable();
  await applySwUpdate(reload);
  return { status: 'updating', targetVersion: decision.targetVersion };
}

/** Resets module state between unit tests. */
export function resetSwUpdateStore(): void {
  snapshot = { updateAvailable: false, updating: false };
  applyHandler = null;
  checkHandler = null;
  inspectHandler = null;
  waitForWaitingHandler = null;
  emit();
}
