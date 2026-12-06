// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  applyTheme,
  PALETTE_STORAGE_KEY,
  readPalettePreference,
  readThemePreference,
  resolveTheme,
  savePalettePreference,
  saveThemePreference,
  systemPrefersLight,
  THEME_STORAGE_KEY,
} from './theme';

function memoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

describe('theme helpers', () => {
  it('defaults to system and persists valid theme and palette choices', () => {
    const storage = memoryStorage();
    expect(readThemePreference(storage)).toBe('system');
    saveThemePreference('light', storage);
    expect(storage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(readThemePreference(storage)).toBe('light');
    storage.setItem(THEME_STORAGE_KEY, 'invalid');
    expect(readThemePreference(storage)).toBe('system');

    expect(readPalettePreference(storage)).toBe('celadon');
    savePalettePreference('shusha', storage);
    expect(storage.getItem(PALETTE_STORAGE_KEY)).toBe('shusha');
    expect(readPalettePreference(storage)).toBe('shusha');
    storage.setItem(PALETTE_STORAGE_KEY, 'unknown');
    expect(readPalettePreference(storage)).toBe('celadon');
  });

  it('resolves system, light and dark modes', () => {
    expect(resolveTheme('system', true)).toBe('light');
    expect(resolveTheme('system', false)).toBe('dark');
    expect(resolveTheme('light', false)).toBe('light');
    expect(resolveTheme('dark', true)).toBe('dark');
  });

  it('applies data-theme, data-palette, colorScheme, html/body background and meta tags across all 12 combinations', async () => {
    const { PALETTE_IDS, PALETTES } = await import('../domain/theme-palettes');
    const themeMeta = document.createElement('meta');
    themeMeta.name = 'theme-color';
    themeMeta.content = '#26343c';
    const schemeMeta = document.createElement('meta');
    schemeMeta.name = 'color-scheme';
    schemeMeta.content = 'dark light';
    document.head.append(themeMeta, schemeMeta);
    try {
      for (const palette of PALETTE_IDS) {
        for (const mode of ['light', 'dark'] as const) {
          const expectedBg = PALETTES[palette][mode].bg;
          expect(applyTheme(mode, document, mode !== 'light', palette)).toBe(mode);
          expect(document.documentElement.dataset.theme).toBe(mode);
          expect(document.documentElement.dataset.palette).toBe(palette);
          expect(document.documentElement.style.colorScheme).toBe(mode);
          expect(themeMeta.content).toBe(expectedBg);
          expect(schemeMeta.content).toBe(mode);
          expect(document.documentElement.style.backgroundColor).not.toBe('');
          expect(document.body.style.backgroundColor).toBe(
            document.documentElement.style.backgroundColor,
          );
        }
      }
    } finally {
      themeMeta.remove();
      schemeMeta.remove();
    }
  });

  it('reads prefers-color-scheme and tolerates failing storage', () => {
    expect(systemPrefersLight(() => ({ matches: true }))).toBe(true);
    expect(systemPrefersLight(() => ({ matches: false }))).toBe(false);
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    expect(readThemePreference(broken)).toBe('system');
    expect(() => saveThemePreference('dark', broken)).not.toThrow();
    expect(readPalettePreference(broken)).toBe('celadon');
    expect(() => savePalettePreference('kincha', broken)).not.toThrow();
  });
});
