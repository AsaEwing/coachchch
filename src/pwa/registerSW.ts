// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { registerSW } from 'virtual:pwa-register';
import { isSessionPath } from './reload-guard';
import {
  hasWaitingSwUpdate,
  markSwUpdateAvailable,
  setSwUpdateHandlers,
  type SwUpdateCheckResult,
  type SwWaitOutcome,
} from './sw-update';

const UPDATE_CHECK_INTERVAL_MS = 60_000;

/**
 * Registers the Workbox Service Worker in prompt mode:
 * - Never auto-reloads while a training session (/sessions/:id) is active.
 * - Exposes apply/check/inspect/waitForWaiting handlers to the sw-update store for UI banners,
 *   manual Settings update checks, and recovery screens.
 * - Re-checks for updates when the app returns to the foreground (debounced).
 */
export interface RegisterSwOptions {
  /** Optional cleanup run right before reloading (e.g. closing IndexedDB before a Dexie upgrade). */
  beforeReload?: () => void;
}

export function registerServiceWorker(options: RegisterSwOptions = {}): void {
  if (!('serviceWorker' in navigator)) return;

  let registration: ServiceWorkerRegistration | undefined;
  let lastCheckAt = Date.now();
  let reloading = false;
  let applying = false;

  const ensureRegistration = async (): Promise<ServiceWorkerRegistration | undefined> => {
    if (!registration) {
      registration = await navigator.serviceWorker.getRegistration();
    }
    return registration;
  };

  const safeReload = () => {
    if (reloading) return;
    if (isSessionPath(window.location.pathname)) {
      markSwUpdateAvailable();
      return;
    }
    reloading = true;
    try {
      options.beforeReload?.();
    } catch {
      // Never block reload if DB close throws.
    }
    window.location.reload();
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (applying) safeReload();
  });

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      // workbox-window dispatches `waiting` whenever registration.waiting is non-null at
      // register() time — even during a first-ever install on Firefox (active === null).
      // Verify a real waiting worker is replacing an already-active worker before notifying UI.
      void ensureRegistration().then((reg) => {
        if (hasWaitingSwUpdate(reg)) markSwUpdateAvailable();
      });
    },
    onNeedReload() {
      safeReload();
    },
    onRegisteredSW(_swUrl, reg) {
      registration = reg;
      if (hasWaitingSwUpdate(reg)) markSwUpdateAvailable();
    },
  });

  const inspect = async (): Promise<SwUpdateCheckResult> => {
    const reg = await ensureRegistration();
    if (!reg) {
      return { hasRegistration: false, hasWaiting: false, hasInstalling: false };
    }
    lastCheckAt = Date.now();
    await reg.update();
    const hasWaiting = hasWaitingSwUpdate(reg);
    if (hasWaiting) markSwUpdateAvailable();
    return {
      hasRegistration: true,
      hasWaiting,
      hasInstalling: Boolean(reg.installing),
    };
  };

  const check = async () => {
    await inspect();
  };

  const waitForWaiting = async (timeoutMs: number): Promise<SwWaitOutcome> => {
    const reg = await ensureRegistration();
    if (!reg) return 'no-registration';
    if (hasWaitingSwUpdate(reg)) {
      markSwUpdateAvailable();
      return 'ready';
    }

    return new Promise<SwWaitOutcome>((resolve) => {
      let settled = false;
      const cleanups: (() => void)[] = [];

      const finish = (outcome: SwWaitOutcome) => {
        if (settled) return;
        settled = true;
        window.clearTimeout(timer);
        for (const fn of cleanups) fn();
        if (outcome === 'ready') markSwUpdateAvailable();
        resolve(outcome);
      };

      const watchWorker = (worker: ServiceWorker | null) => {
        if (!worker) return;
        const onStateChange = () => {
          if (
            (worker.state === 'installed' && Boolean(reg.active)) ||
            worker.state === 'activated' ||
            hasWaitingSwUpdate(reg)
          ) {
            finish('ready');
          }
        };
        worker.addEventListener('statechange', onStateChange);
        cleanups.push(() => worker.removeEventListener('statechange', onStateChange));
        onStateChange();
      };

      const onUpdateFound = () => {
        watchWorker(reg.installing);
      };
      reg.addEventListener('updatefound', onUpdateFound);
      cleanups.push(() => reg.removeEventListener('updatefound', onUpdateFound));

      const timer = window.setTimeout(() => finish('timeout'), timeoutMs);
      watchWorker(reg.installing);
    });
  };

  const apply = async () => {
    applying = true;
    await updateSW(true);
    const reg = await ensureRegistration().catch(() => undefined);
    const waiting = reg?.waiting;
    if (waiting) {
      const onState = () => {
        if (waiting.state === 'activated') {
          waiting.removeEventListener('statechange', onState);
          safeReload();
        }
      };
      waiting.addEventListener('statechange', onState);
      waiting.postMessage({ type: 'SKIP_WAITING' });
    }
    // Fallback if the waiting SW already activated or controllerchange didn't fire (e.g. uncontrolled tab).
    window.setTimeout(() => {
      void ensureRegistration()
        .then((latest) => {
          if (!latest?.waiting) {
            safeReload();
          } else {
            latest.waiting.postMessage({ type: 'SKIP_WAITING' });
          }
        })
        .catch(() => {
          safeReload();
        });
    }, 2500);
  };

  setSwUpdateHandlers({ apply, check, inspect, waitForWaiting });

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (Date.now() - lastCheckAt < UPDATE_CHECK_INTERVAL_MS) return;
      void check().catch(() => undefined);
    });
  }
}
