// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useSyncExternalStore } from 'react';
import type { Locale } from './dictionary';

export const LOCALE_STORAGE_KEY = 'coachchch.locale';

type Listener = () => void;
const listeners = new Set<Listener>();

function readStorage(): Locale | null {
  try {
    const raw = globalThis.localStorage?.getItem(LOCALE_STORAGE_KEY);
    return raw === 'zh-TW' || raw === 'en' ? raw : null;
  } catch {
    return null;
  }
}

let cached: Locale | null = readStorage();

export function getDeviceLocale(): Locale | null {
  const fresh = readStorage();
  if (fresh !== cached) cached = fresh;
  return cached;
}

export function setDeviceLocale(locale: Locale | null): void {
  cached = locale;
  try {
    if (locale) {
      globalThis.localStorage?.setItem(LOCALE_STORAGE_KEY, locale);
    } else {
      globalThis.localStorage?.removeItem(LOCALE_STORAGE_KEY);
    }
  } catch {
    // Ignore storage quota / privacy mode errors.
  }
  for (const fn of listeners) fn();
}

export function subscribeDeviceLocale(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useDeviceLocale(): Locale | null {
  return useSyncExternalStore(subscribeDeviceLocale, getDeviceLocale);
}
