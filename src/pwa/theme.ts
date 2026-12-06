// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import {
  DEFAULT_PALETTE,
  isPaletteId,
  PALETTES,
  type PaletteId,
  type ThemeMode,
} from '../domain/theme-palettes';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ResolvedTheme = ThemeMode;
export type { PaletteId };

export const THEME_STORAGE_KEY = 'coachchch.theme';
export const PALETTE_STORAGE_KEY = 'coachchch.palette';

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'system' || value === 'light' || value === 'dark';
}

function defaultStorage(): Pick<Storage, 'getItem' | 'setItem'> | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function readThemePreference(
  storage: Pick<Storage, 'getItem'> | null | undefined = defaultStorage(),
): ThemePreference {
  try {
    const value = storage?.getItem(THEME_STORAGE_KEY);
    return isThemePreference(value) ? value : 'system';
  } catch {
    return 'system';
  }
}

export function saveThemePreference(
  preference: ThemePreference,
  storage: Pick<Storage, 'setItem'> | null | undefined = defaultStorage(),
): void {
  try {
    storage?.setItem(THEME_STORAGE_KEY, preference);
  } catch {
    // Ignore storage failures.
  }
}

export function readPalettePreference(
  storage: Pick<Storage, 'getItem'> | null | undefined = defaultStorage(),
): PaletteId {
  try {
    const value = storage?.getItem(PALETTE_STORAGE_KEY);
    return isPaletteId(value) ? value : DEFAULT_PALETTE;
  } catch {
    return DEFAULT_PALETTE;
  }
}

export function savePalettePreference(
  palette: PaletteId,
  storage: Pick<Storage, 'setItem'> | null | undefined = defaultStorage(),
): void {
  try {
    storage?.setItem(PALETTE_STORAGE_KEY, palette);
  } catch {
    // Ignore storage failures.
  }
}

export function resolveTheme(preference: ThemePreference, prefersLight: boolean): ResolvedTheme {
  if (preference === 'light' || preference === 'dark') return preference;
  return prefersLight ? 'light' : 'dark';
}

export function systemPrefersLight(
  matchMedia: ((query: string) => { matches: boolean }) | undefined = typeof window === 'undefined'
    ? undefined
    : window.matchMedia?.bind(window),
): boolean {
  return matchMedia?.('(prefers-color-scheme: light)').matches === true;
}

/** Apply palette and light/dark theme to document root, body, and theme/color-scheme meta tags (§5.6 SE-5, M12 B4). */
export function applyTheme(
  preference: ThemePreference,
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document,
  prefersLight: boolean = systemPrefersLight(),
  palette: PaletteId = readPalettePreference(),
): ResolvedTheme {
  const resolved = resolveTheme(preference, prefersLight);
  if (doc) {
    const bg = PALETTES[palette][resolved].bg;
    doc.documentElement.dataset.theme = resolved;
    doc.documentElement.dataset.palette = palette;
    doc.documentElement.style.colorScheme = resolved;
    doc.documentElement.style.backgroundColor = bg;
    if (doc.body) doc.body.style.backgroundColor = bg;
    const themeMeta = doc.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (themeMeta) themeMeta.content = bg;
    const schemeMeta = doc.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (schemeMeta) schemeMeta.content = resolved;
  }
  return resolved;
}
