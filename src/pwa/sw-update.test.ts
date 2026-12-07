// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applySwUpdate,
  checkForSwUpdate,
  getSwUpdateSnapshot,
  hasWaitingSwUpdate,
  markSwUpdateAvailable,
  resetSwUpdateStore,
  runManualUpdateCheck,
  setSwUpdateHandlers,
  subscribeSwUpdate,
} from './sw-update';

afterEach(() => {
  resetSwUpdateStore();
});

function makeJsonResponse(body: unknown, ok = true): Response {
  return {
    ok,
    json: async () => body,
  } as Response;
}

describe('sw-update store', () => {
  it('hasWaitingSwUpdate returns true only when waiting replaces a distinct active worker', () => {
    const workerA = { scriptURL: 'https://coachchch.hui.art/sw.js', state: 'activated' };
    const workerB = { scriptURL: 'https://coachchch.hui.art/sw.js', state: 'installed' };

    expect(hasWaitingSwUpdate(null)).toBe(false);
    expect(hasWaitingSwUpdate(undefined)).toBe(false);
    // Initial SW install on Firefox: waiting is briefly populated while active is still null
    expect(hasWaitingSwUpdate({ active: null, waiting: workerB })).toBe(false);
    // Already activated, no waiting update
    expect(hasWaitingSwUpdate({ active: workerA, waiting: null })).toBe(false);
    // Same worker reference cannot be an update to itself
    expect(hasWaitingSwUpdate({ active: workerA, waiting: workerA })).toBe(false);
    // Genuine update: a new waiting worker alongside an older active worker
    expect(hasWaitingSwUpdate({ active: workerA, waiting: workerB })).toBe(true);
  });

  it('notifies subscribers once when an update becomes available', () => {
    const listener = vi.fn();
    const unsub = subscribeSwUpdate(listener);

    expect(getSwUpdateSnapshot()).toEqual({ updateAvailable: false, updating: false });
    markSwUpdateAvailable();
    markSwUpdateAvailable();
    expect(getSwUpdateSnapshot()).toEqual({ updateAvailable: true, updating: false });
    expect(listener).toHaveBeenCalledTimes(1);

    unsub();
  });

  it('invokes registered apply handler and falls back to reload on missing or throwing handler', async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const reload = vi.fn();
    setSwUpdateHandlers({ apply });

    await applySwUpdate(reload);
    expect(apply).toHaveBeenCalledTimes(1);
    expect(reload).not.toHaveBeenCalled();
    expect(getSwUpdateSnapshot().updating).toBe(true);

    setSwUpdateHandlers({ apply: vi.fn().mockRejectedValue(new Error('sw error')) });
    await applySwUpdate(reload);
    expect(reload).toHaveBeenCalledTimes(1);

    setSwUpdateHandlers({ apply: null });
    await applySwUpdate(reload);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('supports checkForSwUpdate via check or inspect handlers and swallows offline errors', async () => {
    await checkForSwUpdate();
    const check = vi.fn().mockRejectedValue(new Error('offline'));
    setSwUpdateHandlers({ check });
    await expect(checkForSwUpdate()).resolves.toBeUndefined();
    expect(check).toHaveBeenCalledTimes(1);

    // Falls back to inspect handler when check handler is cleared
    const inspect = vi
      .fn()
      .mockResolvedValueOnce({ hasRegistration: true, hasWaiting: false, hasInstalling: false })
      .mockResolvedValueOnce({ hasRegistration: true, hasWaiting: true, hasInstalling: false });
    setSwUpdateHandlers({ check: null, inspect });
    await checkForSwUpdate();
    expect(getSwUpdateSnapshot().updateAvailable).toBe(false);
    await checkForSwUpdate();
    expect(getSwUpdateSnapshot().updateAvailable).toBe(true);
  });

  it('runManualUpdateCheck reports up-to-date when no waiting SW and version matches', async () => {
    const fetchFn = vi.fn().mockResolvedValue(makeJsonResponse({ version: '0.1.0' }));
    const inspect = vi.fn().mockResolvedValue({
      hasRegistration: true,
      hasWaiting: false,
      hasInstalling: false,
    });
    setSwUpdateHandlers({ inspect });

    const res = await runManualUpdateCheck({
      currentVersion: '0.1.0',
      fetchFn,
    });
    expect(res).toEqual({ status: 'up-to-date', version: '0.1.0' });
    expect(fetchFn).toHaveBeenCalledWith('/version.json', { cache: 'no-store' });
    expect(inspect).toHaveBeenCalledTimes(1);
  });

  it('runManualUpdateCheck applies immediately when a waiting SW exists (newer or same version)', async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const onUpdating = vi.fn();
    setSwUpdateHandlers({
      apply,
      inspect: vi.fn().mockResolvedValue({
        hasRegistration: true,
        hasWaiting: true,
        hasInstalling: false,
      }),
    });

    const resNewer = await runManualUpdateCheck({
      currentVersion: '0.1.0',
      fetchFn: vi.fn().mockResolvedValue(makeJsonResponse({ version: '0.2.0' })),
      onUpdating,
    });
    expect(resNewer).toEqual({ status: 'updating', targetVersion: '0.2.0' });
    expect(onUpdating).toHaveBeenCalledWith('0.2.0');
    expect(apply).toHaveBeenCalledTimes(1);

    // Same version hotfix with waiting SW -> targetVersion is null
    resetSwUpdateStore();
    const applyHotfix = vi.fn().mockResolvedValue(undefined);
    const onUpdatingHotfix = vi.fn();
    setSwUpdateHandlers({
      apply: applyHotfix,
      inspect: vi.fn().mockResolvedValue({
        hasRegistration: true,
        hasWaiting: true,
        hasInstalling: false,
      }),
    });
    const resHotfix = await runManualUpdateCheck({
      currentVersion: '0.1.0',
      fetchFn: vi.fn().mockResolvedValue(makeJsonResponse({ version: '0.1.0' })),
      onUpdating: onUpdatingHotfix,
    });
    expect(resHotfix).toEqual({ status: 'updating', targetVersion: null });
    expect(onUpdatingHotfix).toHaveBeenCalledWith(null);
    expect(applyHotfix).toHaveBeenCalledTimes(1);
  });

  it('runManualUpdateCheck waits for installing SW, applies when ready, and returns restart-required on timeout or wait error', async () => {
    const apply = vi.fn().mockResolvedValue(undefined);
    const waitForWaiting = vi
      .fn()
      .mockResolvedValueOnce('ready')
      .mockResolvedValueOnce('timeout')
      .mockRejectedValueOnce(new Error('wait failed'));
    setSwUpdateHandlers({
      apply,
      inspect: vi.fn().mockResolvedValue({
        hasRegistration: true,
        hasWaiting: false,
        hasInstalling: true,
      }),
      waitForWaiting,
    });

    const onUpdating = vi.fn();
    const resReady = await runManualUpdateCheck({
      currentVersion: '0.1.0',
      timeoutMs: 500,
      fetchFn: vi.fn().mockResolvedValue(makeJsonResponse({ version: '0.1.1' })),
      onUpdating,
    });
    expect(resReady).toEqual({ status: 'updating', targetVersion: '0.1.1' });
    expect(onUpdating).toHaveBeenCalledWith('0.1.1');
    expect(waitForWaiting).toHaveBeenCalledWith(500);
    expect(apply).toHaveBeenCalledTimes(1);

    // Reset snapshot.updateAvailable so next call tests wait-for-sw timeout path
    resetSwUpdateStore();
    setSwUpdateHandlers({
      apply,
      inspect: vi.fn().mockResolvedValue({
        hasRegistration: true,
        hasWaiting: false,
        hasInstalling: false,
      }),
      waitForWaiting,
    });
    const resTimeout = await runManualUpdateCheck({
      currentVersion: '0.1.0',
      timeoutMs: 500,
      fetchFn: vi.fn().mockResolvedValue(makeJsonResponse({ version: '0.1.1' })),
    });
    expect(resTimeout).toEqual({ status: 'restart-required', targetVersion: '0.1.1' });

    const resWaitErr = await runManualUpdateCheck({
      currentVersion: '0.1.0',
      timeoutMs: 500,
      fetchFn: vi.fn().mockResolvedValue(makeJsonResponse({ version: '0.1.1' })),
    });
    expect(resWaitErr).toEqual({ status: 'restart-required', targetVersion: '0.1.1' });
  });

  it('runManualUpdateCheck reloads directly when remote is newer and no SW registration exists, and reports errors cleanly', async () => {
    const reload = vi.fn();
    const check = vi.fn().mockResolvedValue(undefined);
    setSwUpdateHandlers({ check });

    const resNoSw = await runManualUpdateCheck({
      currentVersion: '0.1.0',
      fetchFn: vi.fn().mockResolvedValue(makeJsonResponse({ version: '0.1.1' })),
      reload,
    });
    expect(resNoSw).toEqual({ status: 'updating', targetVersion: '0.1.1' });
    expect(check).toHaveBeenCalledTimes(1);
    expect(reload).toHaveBeenCalledTimes(1);

    // HTTP error / network failure / invalid JSON / SW inspect error -> error status
    resetSwUpdateStore();
    expect(
      await runManualUpdateCheck({
        currentVersion: '0.1.0',
        fetchFn: vi.fn().mockResolvedValue(makeJsonResponse({}, false)),
      }),
    ).toEqual({ status: 'error' });

    expect(
      await runManualUpdateCheck({
        currentVersion: '0.1.0',
        fetchFn: vi.fn().mockRejectedValue(new Error('network')),
      }),
    ).toEqual({ status: 'error' });

    expect(
      await runManualUpdateCheck({
        currentVersion: '0.1.0',
        fetchFn: vi.fn().mockResolvedValue(makeJsonResponse({ version: 'bad' })),
      }),
    ).toEqual({ status: 'error' });

    setSwUpdateHandlers({ inspect: vi.fn().mockRejectedValue(new Error('sw update failed')) });
    expect(
      await runManualUpdateCheck({
        currentVersion: '0.1.0',
        fetchFn: vi.fn().mockResolvedValue(makeJsonResponse({ version: '0.1.0' })),
      }),
    ).toEqual({ status: 'error' });

    // Default options path when fetch is mocked on globalThis
    resetSwUpdateStore();
    const origFetch = globalThis.fetch;
    globalThis.fetch = vi.fn().mockResolvedValue(makeJsonResponse({ version: __APP_VERSION__ }));
    try {
      expect(await runManualUpdateCheck()).toEqual({
        status: 'up-to-date',
        version: __APP_VERSION__,
      });
    } finally {
      globalThis.fetch = origFetch;
    }
  });
});
