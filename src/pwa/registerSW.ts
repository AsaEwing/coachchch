// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { registerSW } from 'virtual:pwa-register';
import { isSessionPath } from './reload-guard';
import { markSwUpdateAvailable, setSwUpdateHandlers } from './sw-update';

const UPDATE_CHECK_INTERVAL_MS = 60_000;

/**
 * Registers the Workbox Service Worker in prompt mode:
 * - Never auto-reloads while a training session (/sessions/:id) is active.
 * - Exposes apply/check handlers to the sw-update store for UI banners and recovery screens.
 * - Re-checks for updates when the app returns to the foreground (debounced).
 */
export function registerServiceWorker(): void {
  if (!('serviceWorker' in navigator)) return;

  let registration: ServiceWorkerRegistration | undefined;
  let lastCheckAt = Date.now();
  let reloading = false;

  const safeReload = () => {
    if (reloading) return;
    if (isSessionPath(window.location.pathname)) {
      markSwUpdateAvailable();
      return;
    }
    reloading = true;
    window.location.reload();
  };

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      markSwUpdateAvailable();
    },
    onNeedReload() {
      safeReload();
    },
    onRegisteredSW(_swUrl, reg) {
      registration = reg;
      if (reg?.waiting) markSwUpdateAvailable();
    },
  });

  const check = async () => {
    if (!registration) {
      registration = await navigator.serviceWorker.getRegistration();
    }
    if (!registration) return;
    lastCheckAt = Date.now();
    await registration.update();
    if (registration.waiting) markSwUpdateAvailable();
  };

  const apply = async () => {
    await updateSW(true);
    // Fallback in case the waiting SW already activated or controllerchange didn't fire.
    window.setTimeout(() => {
      if (!reloading) {
        reloading = true;
        window.location.reload();
      }
    }, 2500);
  };

  setSwUpdateHandlers({ apply, check });

  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState !== 'visible') return;
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      if (Date.now() - lastCheckAt < UPDATE_CHECK_INTERVAL_MS) return;
      void check().catch(() => undefined);
    });
  }
}
