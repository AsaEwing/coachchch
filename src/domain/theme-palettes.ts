// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Six theme palettes (dark & light) with WCAG AA "keep" adjustments (M12 B1-B6).
// Preserves celadon dark brand surface #3a4e5a while allowing per-palette status overrides.
export const PALETTE_IDS = [
  'celadon',
  'gunjo',
  'rokusho',
  'shusha',
  'kincha',
  'haizakura',
] as const;

export type PaletteId = (typeof PALETTE_IDS)[number];
export type ThemeMode = 'dark' | 'light';

export const DEFAULT_PALETTE: PaletteId = 'celadon';

export interface StatusColors {
  warn: string;
  ok: string;
  over: string;
  danger: string;
  dangerOn: string;
  dangerText: string;
}

export interface PaletteModeBase {
  bg: string;
  surface: string;
  text: string;
  accent: string;
  on: string;
  /** Optional per-palette status overrides (e.g., celadon dark keeps #3a4e5a surface). */
  statusOverrides?: Partial<StatusColors>;
  /** Optional muted text mix percentage (text % with bg); defaults to dark 64 / light 70. */
  mutedPct?: number;
}

export interface PaletteDefinition {
  id: PaletteId;
  dark: PaletteModeBase;
  light: PaletteModeBase;
}

export const DEFAULT_STATUS_COLORS: Readonly<Record<ThemeMode, StatusColors>> = {
  dark: {
    warn: '#d4b06a',
    ok: '#7fb3a6',
    over: '#b1a2cc',
    danger: '#b42318',
    dangerOn: '#ffffff',
    dangerText: '#f7b2b2',
  },
  light: {
    warn: '#8c5f18',
    ok: '#3f7569',
    over: '#6b5a8e',
    danger: '#b42318',
    dangerOn: '#ffffff',
    dangerText: '#b42318',
  },
};

export const DEFAULT_MUTED_PCT: Readonly<Record<ThemeMode, number>> = {
  dark: 64,
  light: 70,
};

/** Exact palette values matching docs/design/demo/theme.js colors(p, m, 'keep'). */
export const PALETTES: Readonly<Record<PaletteId, PaletteDefinition>> = {
  celadon: {
    id: 'celadon',
    dark: {
      bg: '#26343c',
      surface: '#3a4e5a',
      text: '#ede8e0',
      accent: '#98c9bc',
      on: '#14201c',
      statusOverrides: { warn: '#dcba78', ok: '#98c9bc', over: '#c2b5da' },
      mutedPct: 76,
    },
    light: {
      bg: '#ede8e0',
      surface: '#f8f5ef',
      text: '#252220',
      accent: '#3f7569',
      on: '#ffffff',
    },
  },
  gunjo: {
    id: 'gunjo',
    dark: {
      bg: '#1a2630',
      surface: '#24323e',
      text: '#ede8e0',
      accent: '#8fa9d6',
      on: '#14203a',
    },
    light: {
      bg: '#ece7de',
      surface: '#faf7f1',
      text: '#1a3040',
      accent: '#2f4f86',
      on: '#ffffff',
    },
  },
  rokusho: {
    id: 'rokusho',
    dark: {
      bg: '#1c2622',
      surface: '#27332e',
      text: '#ece8de',
      accent: '#6fb38f',
      on: '#0e2219',
    },
    light: {
      bg: '#ebe7dc',
      surface: '#f9f7f1',
      text: '#1f2a24',
      accent: '#2f6b4f',
      on: '#ffffff',
    },
  },
  shusha: {
    id: 'shusha',
    dark: {
      bg: '#23201e',
      surface: '#312c29',
      text: '#ede8e0',
      accent: '#e07a5f',
      on: '#2a0f08',
    },
    light: {
      bg: '#efe9df',
      surface: '#fbf8f2',
      text: '#252220',
      accent: '#b14a2e',
      on: '#ffffff',
    },
  },
  kincha: {
    id: 'kincha',
    dark: {
      bg: '#22262a',
      surface: '#2f353a',
      text: '#ede8e0',
      accent: '#c9a46e',
      on: '#2a1d0a',
    },
    light: {
      bg: '#e9e3d8',
      surface: '#f8f5ef',
      text: '#252220',
      accent: '#8a6a40',
      on: '#ffffff',
    },
  },
  haizakura: {
    id: 'haizakura',
    dark: {
      bg: '#2a2b31',
      surface: '#36373f',
      text: '#ede8e0',
      accent: '#c8a49a',
      on: '#2c1813',
    },
    light: {
      bg: '#eee8e2',
      surface: '#fbf8f5',
      text: '#2a2224',
      accent: '#8f5a4e',
      on: '#ffffff',
    },
  },
};

export function isPaletteId(value: unknown): value is PaletteId {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PALETTES, value);
}

export type Rgb = readonly [number, number, number];

export function parseHex(hex: string): Rgb {
  const clean = hex.replace('#', '');
  return [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16),
  ];
}

export function formatHex([r, g, b]: Rgb): string {
  const to2 = (n: number) =>
    Math.max(0, Math.min(255, Math.round(n)))
      .toString(16)
      .padStart(2, '0');
  return `#${to2(r)}${to2(g)}${to2(b)}`;
}

/** sRGB mix equivalent to CSS `color-mix(in srgb, a pct%, b)`. */
export function mixHex(a: string, pct: number, b: string): string {
  const A = parseHex(a);
  const B = parseHex(b);
  const p = pct / 100;
  return formatHex([
    A[0] * p + B[0] * (1 - p),
    A[1] * p + B[1] * (1 - p),
    A[2] * p + B[2] * (1 - p),
  ]);
}

/** WCAG 2.1 relative luminance. */
export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
}

/** WCAG 2.1 contrast ratio between two hex colors (1 to 21). */
export function contrastRatio(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const light = Math.max(l1, l2);
  const dark = Math.min(l1, l2);
  return (light + 0.05) / (dark + 0.05);
}

export interface ResolvedPaletteTokens {
  bg: string;
  surface: string;
  text: string;
  accent: string;
  on: string;
  inset: string;
  line: string;
  line2: string;
  muted: string;
  muted2: string;
  text2: string;
  accentHi: string;
  accentDim: string;
  warn: string;
  ok: string;
  over: string;
  danger: string;
  dangerOn: string;
  dangerText: string;
  warnDim: string;
  overDim: string;
  badDim: string;
  muscle: string;
  mutedPct: number;
}

/** Resolve all base and derived hex tokens for a palette + dark/light mode. */
export function resolvePaletteTokens(palette: PaletteId, mode: ThemeMode): ResolvedPaletteTokens {
  const base = PALETTES[palette][mode];
  const statusBase = DEFAULT_STATUS_COLORS[mode];
  const warn = base.statusOverrides?.warn ?? statusBase.warn;
  const ok = base.statusOverrides?.ok ?? statusBase.ok;
  const over = base.statusOverrides?.over ?? statusBase.over;
  const danger = base.statusOverrides?.danger ?? statusBase.danger;
  const dangerOn = base.statusOverrides?.dangerOn ?? statusBase.dangerOn;
  const dangerText = base.statusOverrides?.dangerText ?? statusBase.dangerText;
  const mutedPct = base.mutedPct ?? DEFAULT_MUTED_PCT[mode];

  return {
    bg: base.bg,
    surface: base.surface,
    text: base.text,
    accent: base.accent,
    on: base.on,
    inset: mode === 'dark' ? mixHex(base.bg, 70, '#000000') : base.bg,
    line: mixHex(base.text, 20, base.bg),
    line2: mixHex(base.text, 32, base.bg),
    muted: mixHex(base.text, mutedPct, base.bg),
    muted2: mixHex(base.text, 48, base.bg),
    text2: mixHex(base.text, 85, base.bg),
    accentHi: mixHex(base.accent, 70, base.text),
    accentDim: mixHex(base.accent, 35, base.bg),
    warn,
    ok,
    over,
    danger,
    dangerOn,
    dangerText,
    warnDim: mixHex(warn, 25, base.bg),
    overDim: mixHex(over, 25, base.bg),
    badDim: mixHex(base.accent, 25, base.bg),
    muscle: mixHex(base.text, 35, base.surface),
    mutedPct,
  };
}
