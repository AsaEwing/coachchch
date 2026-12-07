// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { lazy, type ComponentType } from 'react';

export const CHUNK_RELOAD_GUARD_KEY = 'coachchch.chunkReload';
export const CHUNK_RELOAD_COOLDOWN_MS = 15_000;

const CHUNK_ERROR_PATTERNS = [
  /Failed to fetch dynamically imported module/i,
  /Importing a module script failed/i,
  /error loading dynamically imported module/i,
  /Loading chunk .* failed/i,
  /Unable to preload CSS/i,
  /Expected a JavaScript(?:-or-Wasm)? module script/i,
  /MIME type/i,
];

/** True when an error indicates a stale or failed lazy JS/CSS chunk import after an app deploy. */
export function isChunkLoadError(err: unknown): boolean {
  if (!err) return false;
  if (typeof err === 'string') {
    return CHUNK_ERROR_PATTERNS.some((re) => re.test(err));
  }
  if (typeof err !== 'object') return false;
  const obj = err as { name?: unknown; message?: unknown };
  if (obj.name === 'ChunkLoadError') return true;
  if (typeof obj.message === 'string') {
    return CHUNK_ERROR_PATTERNS.some((re) => re.test(obj.message as string));
  }
  return false;
}

export interface ChunkRecoveryOptions {
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> | null;
  reload?: () => void;
  beforeReload?: () => void;
  now?: () => number;
  pathname?: string;
}

function defaultStorage(): Storage | null {
  try {
    return typeof sessionStorage !== 'undefined' ? sessionStorage : null;
  } catch {
    return null;
  }
}

function defaultPathname(): string {
  return typeof window !== 'undefined' ? window.location.pathname : '/';
}

function defaultReload(): void {
  if (typeof window !== 'undefined') window.location.reload();
}

/**
 * Attempts a single guarded reload to recover from a stale chunk after a Service Worker update.
 * Stores a short-lived marker in sessionStorage so persistent failures never loop infinitely.
 * Returns true if a reload was initiated, false if already reloaded recently (caller should show fallback UI).
 */
export function tryRecoverFromChunkError(options: ChunkRecoveryOptions = {}): boolean {
  const storage = options.storage !== undefined ? options.storage : defaultStorage();
  const reload = options.reload ?? defaultReload;
  const now = (options.now ?? Date.now)();
  const pathname = options.pathname ?? defaultPathname();

  if (storage) {
    try {
      const raw = storage.getItem(CHUNK_RELOAD_GUARD_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { at?: unknown; path?: unknown };
        if (
          typeof parsed.at === 'number' &&
          now - parsed.at < CHUNK_RELOAD_COOLDOWN_MS &&
          parsed.path === pathname
        ) {
          return false;
        }
      }
      storage.setItem(CHUNK_RELOAD_GUARD_KEY, JSON.stringify({ at: now, path: pathname }));
    } catch {
      // sessionStorage unavailable (e.g. strict privacy mode) — fall through to fallback UI
      return false;
    }
  }

  try {
    options.beforeReload?.();
  } catch {
    // Ignore DB-close errors during emergency reload.
  }
  reload();
  return true;
}

let beforeReloadHook: (() => void) | undefined;
let preloadReloadPending = false;

/** Clears the one-shot chunk reload guard (e.g. when the user explicitly clicks Reload). */
export function clearChunkReloadGuard(
  storage: Pick<Storage, 'removeItem'> | null = defaultStorage(),
): void {
  preloadReloadPending = false;
  try {
    storage?.removeItem(CHUNK_RELOAD_GUARD_KEY);
  } catch {
    // Ignore storage access errors.
  }
}

/** Register a cleanup callback (such as closing IndexedDB) before any chunk-recovery reload. */
export function setChunkRecoveryBeforeReload(fn: (() => void) | undefined): void {
  beforeReloadHook = fn;
}

/**
 * Listens for Vite's `vite:preloadError` event (fired when a dynamic import or preloaded CSS
 * fails after a deploy) and performs a single guarded reload.
 */
export function attachPreloadErrorHandler(
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
  options: ChunkRecoveryOptions = {},
): () => void {
  const onPreloadError = (event: Event) => {
    const recovered = tryRecoverFromChunkError({
      beforeReload: beforeReloadHook,
      ...options,
    });
    if (recovered) {
      preloadReloadPending = true;
      event.preventDefault();
    }
  };
  target.addEventListener('vite:preloadError', onPreloadError);
  return () => target.removeEventListener('vite:preloadError', onPreloadError);
}

/**
 * Wraps `React.lazy` so stale chunk import failures after a deploy trigger a single guarded
 * auto-reload; if the reload guard is already set (persistent error), rethrows for ErrorBoundary.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyWithRecovery<T extends ComponentType<any>>(
  loader: () => Promise<{ default: T }>,
  options?: ChunkRecoveryOptions,
) {
  return lazy(async () => {
    try {
      return await loader();
    } catch (err) {
      if (preloadReloadPending) {
        return new Promise<{ default: T }>(() => {});
      }
      if (isChunkLoadError(err)) {
        const reloaded = tryRecoverFromChunkError({
          beforeReload: beforeReloadHook,
          ...options,
        });
        if (reloaded) {
          // Keep <Suspense> fallback visible while the browser navigates to the fresh page.
          return new Promise<{ default: T }>(() => {});
        }
      }
      throw err;
    }
  });
}
