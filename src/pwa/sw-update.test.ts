// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applySwUpdate,
  checkForSwUpdate,
  getSwUpdateSnapshot,
  markSwUpdateAvailable,
  resetSwUpdateStore,
  setSwUpdateHandlers,
  subscribeSwUpdate,
} from './sw-update';

afterEach(() => {
  resetSwUpdateStore();
});

describe('sw-update store', () => {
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

  it('swallows offline errors when checking for updates', async () => {
    await checkForSwUpdate();
    const check = vi.fn().mockRejectedValue(new Error('offline'));
    setSwUpdateHandlers({ check });
    await expect(checkForSwUpdate()).resolves.toBeUndefined();
    expect(check).toHaveBeenCalledTimes(1);
  });
});
