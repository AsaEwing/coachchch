// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { registerSW } from 'virtual:pwa-register';

export function registerServiceWorker(): void {
  if ('serviceWorker' in navigator) registerSW({ immediate: true });
}
