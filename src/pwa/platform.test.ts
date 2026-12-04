// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  detectPlatformSummary,
  dismissIosInstallPrompt,
  IOS_INSTALL_DISMISSED_KEY,
  isIosDevice,
  isIosInstallDismissed,
  isIosSafari,
  isStandaloneMode,
  shouldShowIosInstallPrompt,
} from './platform';

const IPHONE_SAFARI =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Mobile/15E148 Safari/604.1';
const IPAD_DESKTOP_SAFARI =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.4 Safari/605.1.15';
const IPHONE_CHROME =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/123.0 Mobile/15E148 Safari/604.1';
const ANDROID_CHROME =
  'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Mobile Safari/537.36';
const WINDOWS_CHROME =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/123.0 Safari/537.36';
const LINUX_FIREFOX =
  'Mozilla/5.0 (X11; Ubuntu; Linux x86_64; rv:124.0) Gecko/20100101 Firefox/124.0';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

describe('isStandaloneMode', () => {
  it('detects navigator.standalone on iOS', () => {
    expect(isStandaloneMode({ standalone: true })).toBe(true);
    expect(isStandaloneMode({ standalone: false })).toBe(false);
  });

  it('detects display-mode: standalone media query', () => {
    expect(isStandaloneMode({ matchMedia: (q) => ({ matches: q.includes('standalone') }) })).toBe(
      true,
    );
    expect(isStandaloneMode({ matchMedia: () => ({ matches: false }) })).toBe(false);
  });
});

describe('isIosDevice & isIosSafari', () => {
  it('recognizes iPhone Safari and iPadOS desktop-UA Safari', () => {
    expect(isIosDevice({ userAgent: IPHONE_SAFARI })).toBe(true);
    expect(isIosSafari({ userAgent: IPHONE_SAFARI })).toBe(true);
    expect(isIosDevice({ userAgent: IPAD_DESKTOP_SAFARI, maxTouchPoints: 5 })).toBe(true);
    expect(isIosSafari({ userAgent: IPAD_DESKTOP_SAFARI, maxTouchPoints: 5 })).toBe(true);
  });

  it('excludes macOS desktop, third-party iOS browsers and Android', () => {
    expect(isIosDevice({ userAgent: IPAD_DESKTOP_SAFARI, maxTouchPoints: 0 })).toBe(false);
    expect(isIosSafari({ userAgent: IPAD_DESKTOP_SAFARI, maxTouchPoints: 0 })).toBe(false);
    expect(isIosSafari({ userAgent: IPHONE_CHROME })).toBe(false);
    expect(isIosSafari({ userAgent: ANDROID_CHROME })).toBe(false);
  });
});

describe('detectPlatformSummary', () => {
  it('returns simplified platform labels without raw UA strings', () => {
    expect(detectPlatformSummary({ userAgent: IPHONE_SAFARI })).toBe('iOS');
    expect(detectPlatformSummary({ userAgent: IPAD_DESKTOP_SAFARI, maxTouchPoints: 5 })).toBe(
      'iOS',
    );
    expect(detectPlatformSummary({ userAgent: ANDROID_CHROME })).toBe('Android');
    expect(detectPlatformSummary({ userAgent: WINDOWS_CHROME })).toBe('Windows');
    expect(detectPlatformSummary({ userAgent: IPAD_DESKTOP_SAFARI, maxTouchPoints: 0 })).toBe(
      'macOS',
    );
    expect(detectPlatformSummary({ userAgent: LINUX_FIREFOX })).toBe('Linux');
    expect(detectPlatformSummary({ userAgent: '' })).toBe('Other');
  });
});

describe('shouldShowIosInstallPrompt', () => {
  it('shows once on iOS Safari non-standalone, then stops after dismissal', () => {
    const storage = memoryStorage();
    const env = { userAgent: IPHONE_SAFARI, standalone: false, storage };
    expect(shouldShowIosInstallPrompt(env)).toBe(true);
    dismissIosInstallPrompt(storage);
    expect(storage.getItem(IOS_INSTALL_DISMISSED_KEY)).toBe('1');
    expect(isIosInstallDismissed(storage)).toBe(true);
    expect(shouldShowIosInstallPrompt(env)).toBe(false);
  });

  it('does not show when standalone or not iOS Safari', () => {
    const storage = memoryStorage();
    expect(
      shouldShowIosInstallPrompt({ userAgent: IPHONE_SAFARI, standalone: true, storage }),
    ).toBe(false);
    expect(
      shouldShowIosInstallPrompt({ userAgent: ANDROID_CHROME, standalone: false, storage }),
    ).toBe(false);
  });

  it('tolerates throwing storage without crashing', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(isIosInstallDismissed(broken)).toBe(false);
    expect(() => dismissIosInstallPrompt(broken)).not.toThrow();
  });
});
