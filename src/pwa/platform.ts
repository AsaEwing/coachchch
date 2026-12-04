// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export type PlatformSummary = 'iOS' | 'Android' | 'macOS' | 'Windows' | 'Linux' | 'Other';

export const IOS_INSTALL_DISMISSED_KEY = 'coachchch.iosInstallDismissed';

export interface PlatformEnv {
  userAgent?: string;
  maxTouchPoints?: number;
  standalone?: boolean;
  matchMedia?: (query: string) => { matches: boolean };
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null;
}

function defaultEnv(): PlatformEnv {
  const nav = typeof navigator === 'undefined' ? undefined : navigator;
  const win = typeof window === 'undefined' ? undefined : window;
  let storage: Pick<Storage, 'getItem' | 'setItem'> | null = null;
  try {
    storage = typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    storage = null;
  }
  return {
    userAgent: nav?.userAgent ?? '',
    maxTouchPoints: nav?.maxTouchPoints ?? 0,
    standalone: (nav as { standalone?: boolean } | undefined)?.standalone,
    matchMedia: win?.matchMedia?.bind(win),
    storage,
  };
}

/** Whether the app runs as an installed Home Screen / standalone PWA (§6.3). */
export function isStandaloneMode(env: PlatformEnv = defaultEnv()): boolean {
  if (env.standalone === true) return true;
  return env.matchMedia?.('(display-mode: standalone)').matches === true;
}

/** True for iPhone, iPad, iPod, including iPadOS reporting a desktop macOS UA. */
export function isIosDevice(env: PlatformEnv = defaultEnv()): boolean {
  const ua = env.userAgent ?? '';
  if (/iPad|iPhone|iPod/i.test(ua)) return true;
  return /Macintosh/i.test(ua) && (env.maxTouchPoints ?? 0) > 1;
}

/** True when opened in iOS / iPadOS Safari (excluding third-party iOS browsers). */
export function isIosSafari(env: PlatformEnv = defaultEnv()): boolean {
  if (!isIosDevice(env)) return false;
  const ua = env.userAgent ?? '';
  return /Safari/i.test(ua) && !/(CriOS|FxiOS|EdgiOS|OPiOS|DuckDuckGo)/i.test(ua);
}

/** Coarse platform label for feedback prefill (§9.1 ②); never includes full User-Agent. */
export function detectPlatformSummary(env: PlatformEnv = defaultEnv()): PlatformSummary {
  if (isIosDevice(env)) return 'iOS';
  const ua = env.userAgent ?? '';
  if (/Android/i.test(ua)) return 'Android';
  if (/Windows/i.test(ua)) return 'Windows';
  if (/Macintosh|Mac OS X/i.test(ua)) return 'macOS';
  if (/Linux/i.test(ua)) return 'Linux';
  return 'Other';
}

export function isIosInstallDismissed(
  storage: Pick<Storage, 'getItem'> | null | undefined = defaultEnv().storage,
): boolean {
  try {
    return storage?.getItem(IOS_INSTALL_DISMISSED_KEY) === '1';
  } catch {
    return false;
  }
}

export function dismissIosInstallPrompt(
  storage: Pick<Storage, 'setItem'> | null | undefined = defaultEnv().storage,
): void {
  try {
    storage?.setItem(IOS_INSTALL_DISMISSED_KEY, '1');
  } catch {
    // Ignore storage failures (e.g. private browsing quota errors).
  }
}

/** Show the one-time "Add to Home Screen" guide only in iOS Safari tabs (§6.3). */
export function shouldShowIosInstallPrompt(env: PlatformEnv = defaultEnv()): boolean {
  return isIosSafari(env) && !isStandaloneMode(env) && !isIosInstallDismissed(env.storage);
}
