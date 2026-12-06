// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  contrastRatio,
  DEFAULT_PALETTE,
  isPaletteId,
  mixHex,
  PALETTE_IDS,
  PALETTES,
  resolvePaletteTokens,
  type ThemeMode,
} from './theme-palettes';

const MODES: ThemeMode[] = ['dark', 'light'];

describe('theme-palettes', () => {
  it('validates palette ids and keeps celadon as default with preserved dark surface', () => {
    expect(DEFAULT_PALETTE).toBe('celadon');
    expect(PALETTE_IDS).toEqual(['celadon', 'gunjo', 'rokusho', 'shusha', 'kincha', 'haizakura']);
    for (const id of PALETTE_IDS) expect(isPaletteId(id)).toBe(true);
    expect(isPaletteId('unknown')).toBe(false);
    expect(isPaletteId(null)).toBe(false);
    expect(PALETTES.celadon.dark.surface).toBe('#3a4e5a');
  });

  it('computes WCAG contrast ratios accurately', () => {
    expect(contrastRatio('#ffffff', '#000000')).toBeCloseTo(21, 5);
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#777777', '#777777')).toBeCloseTo(1, 5);
    expect(mixHex('#ffffff', 50, '#000000')).toBe('#808080');
  });

  it('meets WCAG AA (>= 4.5:1) across all 12 palette x mode combinations (144 contrast pairs)', () => {
    for (const id of PALETTE_IDS) {
      for (const mode of MODES) {
        const t = resolvePaletteTokens(id, mode);
        const pairs: [string, string, string][] = [
          ['text/bg', t.text, t.bg],
          ['text/surface', t.text, t.surface],
          ['muted/bg', t.muted, t.bg],
          ['muted/surface', t.muted, t.surface],
          ['on/accent', t.on, t.accent],
          ['accent/surface', t.accent, t.surface],
          ['warn/surface', t.warn, t.surface],
          ['ok/surface', t.ok, t.surface],
          ['over/surface', t.over, t.surface],
          ['dangerText/bg', t.dangerText, t.bg],
          ['dangerText/surface', t.dangerText, t.surface],
          ['dangerOn/danger', t.dangerOn, t.danger],
        ];
        for (const [label, fg, bg] of pairs) {
          const ratio = contrastRatio(fg, bg);
          expect(ratio, `${id}.${mode} ${label} (${fg} on ${bg})`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });
});
