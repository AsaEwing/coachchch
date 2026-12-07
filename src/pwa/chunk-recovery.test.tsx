// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { render, screen } from '@testing-library/react';
import { Suspense } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  attachPreloadErrorHandler,
  CHUNK_RELOAD_COOLDOWN_MS,
  CHUNK_RELOAD_GUARD_KEY,
  clearChunkReloadGuard,
  isChunkLoadError,
  lazyWithRecovery,
  setChunkRecoveryBeforeReload,
  tryRecoverFromChunkError,
} from './chunk-recovery';

function createMemoryStorage(): Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> {
  const map = new Map<string, string>();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

afterEach(() => {
  setChunkRecoveryBeforeReload(undefined);
  clearChunkReloadGuard();
});

describe('isChunkLoadError', () => {
  it('detects dynamic import, MIME mismatch, and ChunkLoadError failures', () => {
    expect(
      isChunkLoadError(new TypeError('Failed to fetch dynamically imported module: /x.js')),
    ).toBe(true);
    expect(isChunkLoadError(new TypeError('Importing a module script failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('error loading dynamically imported module'))).toBe(true);
    expect(isChunkLoadError(new Error('Loading chunk 42 failed.'))).toBe(true);
    expect(isChunkLoadError(new Error('Unable to preload CSS for /assets/x.css'))).toBe(true);
    expect(
      isChunkLoadError(
        new TypeError(
          'Expected a JavaScript-or-Wasm module script but the server responded with a MIME type of "text/html"',
        ),
      ),
    ).toBe(true);
    expect(isChunkLoadError('Failed to fetch dynamically imported module')).toBe(true);
    expect(isChunkLoadError({ name: 'ChunkLoadError' })).toBe(true);
  });

  it('ignores non-chunk errors and non-objects', () => {
    expect(isChunkLoadError(null)).toBe(false);
    expect(isChunkLoadError(undefined)).toBe(false);
    expect(isChunkLoadError(42)).toBe(false);
    expect(isChunkLoadError(new Error('Normal render crash'))).toBe(false);
    expect(isChunkLoadError({ name: 'OtherError' })).toBe(false);
  });
});

describe('tryRecoverFromChunkError', () => {
  it('reloads once per pathname within cooldown and prevents infinite reload loops', () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();
    const beforeReload = vi.fn();
    let now = 10_000;

    expect(
      tryRecoverFromChunkError({
        storage,
        reload,
        beforeReload,
        now: () => now,
        pathname: '/settings',
      }),
    ).toBe(true);
    expect(beforeReload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);

    // Within cooldown on the same pathname -> refuse to reload again.
    now += 1000;
    expect(
      tryRecoverFromChunkError({
        storage,
        reload,
        beforeReload,
        now: () => now,
        pathname: '/settings',
      }),
    ).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    // Different pathname -> allowed to recover once there.
    expect(
      tryRecoverFromChunkError({
        storage,
        reload,
        beforeReload,
        now: () => now,
        pathname: '/exercises',
      }),
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);

    // After cooldown expires on same pathname -> allowed again.
    now += CHUNK_RELOAD_COOLDOWN_MS + 1;
    expect(
      tryRecoverFromChunkError({
        storage,
        reload,
        beforeReload,
        now: () => now,
        pathname: '/exercises',
      }),
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(3);
  });

  it('falls back safely without reloading when storage throws', () => {
    const brokenStorage = {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {
        throw new Error('SecurityError');
      },
    };
    const reload = vi.fn();
    expect(tryRecoverFromChunkError({ storage: brokenStorage, reload })).toBe(false);
    expect(reload).not.toHaveBeenCalled();
    expect(() => clearChunkReloadGuard(brokenStorage)).not.toThrow();
  });

  it('still reloads even when beforeReload throws or storage is null', () => {
    const reload = vi.fn();
    expect(
      tryRecoverFromChunkError({
        storage: null,
        reload,
        beforeReload: () => {
          throw new Error('close failed');
        },
      }),
    ).toBe(true);
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('clearChunkReloadGuard removes the stored marker', () => {
    const storage = createMemoryStorage();
    storage.setItem(CHUNK_RELOAD_GUARD_KEY, JSON.stringify({ at: 1, path: '/settings' }));
    clearChunkReloadGuard(storage);
    expect(storage.getItem(CHUNK_RELOAD_GUARD_KEY)).toBeNull();
  });
});

describe('attachPreloadErrorHandler', () => {
  it('calls preventDefault and triggers beforeReload + reload on first vite:preloadError, not on second', () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();
    const beforeReload = vi.fn();
    setChunkRecoveryBeforeReload(beforeReload);

    const target = new EventTarget();
    const detach = attachPreloadErrorHandler(target as unknown as Window, {
      storage,
      reload,
      now: () => 50_000,
      pathname: '/settings',
    });

    const ev1 = new Event('vite:preloadError', { cancelable: true });
    target.dispatchEvent(ev1);
    expect(ev1.defaultPrevented).toBe(true);
    expect(beforeReload).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);

    const ev2 = new Event('vite:preloadError', { cancelable: true });
    target.dispatchEvent(ev2);
    expect(ev2.defaultPrevented).toBe(false);
    expect(reload).toHaveBeenCalledTimes(1);

    detach();
  });
});

describe('lazyWithRecovery', () => {
  it('renders resolved lazy components normally', async () => {
    const LazyOk = lazyWithRecovery(async () => ({
      default: ({ label }: { label: string }) => <div>{label}</div>,
    }));
    render(
      <Suspense fallback={<div>loading</div>}>
        <LazyOk label="loaded-ok" />
      </Suspense>,
    );
    expect(await screen.findByText('loaded-ok')).toBeInTheDocument();
  });

  it('triggers a single reload and holds suspense when chunk import fails once', async () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();
    const LazyFail = lazyWithRecovery(
      async () => {
        throw new TypeError('Failed to fetch dynamically imported module: /assets/Settings-old.js');
      },
      { storage, reload, now: () => 1000, pathname: '/settings' },
    );

    render(
      <Suspense fallback={<div>suspense-fallback</div>}>
        <LazyFail />
      </Suspense>,
    );
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(screen.getByText('suspense-fallback')).toBeInTheDocument();
  });

  it('rethrows chunk error when cooldown guard is already active so ErrorBoundary can catch it', async () => {
    const storage = createMemoryStorage();
    storage.setItem(CHUNK_RELOAD_GUARD_KEY, JSON.stringify({ at: 1000, path: '/settings' }));
    const reload = vi.fn();
    const LazyFail = lazyWithRecovery(
      async () => {
        throw new TypeError('Failed to fetch dynamically imported module: /assets/Settings-old.js');
      },
      { storage, reload, now: () => 2000, pathname: '/settings' },
    );

    // Invoke the underlying loader via React's lazy payload indirectly by capturing rejection in ErrorBoundary
    const consoleErr = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { ErrorBoundary } = await import('../features/app/ErrorBoundary');
    try {
      render(
        <ErrorBoundary onReload={reload}>
          <Suspense fallback={<div>loading</div>}>
            <LazyFail />
          </Suspense>
        </ErrorBoundary>,
      );
      expect(
        await screen.findByRole('heading', { name: 'App 已更新，需要重新整理' }),
      ).toBeInTheDocument();
      expect(reload).not.toHaveBeenCalled();
    } finally {
      consoleErr.mockRestore();
    }
  });

  it('holds suspense without throwing when a vite:preloadError reload is already in flight', async () => {
    const storage = createMemoryStorage();
    const reload = vi.fn();
    const target = new EventTarget();
    const detach = attachPreloadErrorHandler(target as unknown as Window, {
      storage,
      reload,
      now: () => 50_000,
      pathname: '/settings',
    });
    target.dispatchEvent(new Event('vite:preloadError', { cancelable: true }));
    expect(reload).toHaveBeenCalledTimes(1);

    const LazyAfterPreventDefault = lazyWithRecovery(async () => {
      throw new TypeError("Cannot read properties of undefined (reading 'SettingsPage')");
    });
    render(
      <Suspense fallback={<div>reloading-suspense</div>}>
        <LazyAfterPreventDefault />
      </Suspense>,
    );
    expect(screen.getByText('reloading-suspense')).toBeInTheDocument();
    detach();
  });
});
