// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { createContext, useContext } from 'react';
import { DEFAULT_PALETTE, type PaletteId } from '../domain/theme-palettes';
import type { PersistResult } from './persist';
import type { PlatformSummary } from './platform';
import type { ManualUpdateOptions, ManualUpdateOutcome } from './sw-update';
import type { ResolvedTheme, ThemePreference } from './theme';

export type PersistStatus = PersistResult | 'pending';

export interface PwaState {
  persistStatus: PersistStatus;
  standalone: boolean;
  iosSafari: boolean;
  platform: PlatformSummary;
  theme: ThemePreference;
  resolvedTheme: ResolvedTheme;
  setTheme: (preference: ThemePreference) => void;
  palette: PaletteId;
  setPalette: (palette: PaletteId) => void;
  showIosBanner: boolean;
  dismissIosBanner: () => void;
  iosGuideOpen: boolean;
  setIosGuideOpen: (open: boolean) => void;
  swUpdateAvailable: boolean;
  swUpdating: boolean;
  applySwUpdate: () => Promise<void>;
  checkForSwUpdate: () => Promise<void>;
  checkAndApplyUpdate: (options?: ManualUpdateOptions) => Promise<ManualUpdateOutcome>;
}

export const PwaContext = createContext<PwaState>({
  persistStatus: 'unsupported',
  standalone: false,
  iosSafari: false,
  platform: 'Other',
  theme: 'system',
  resolvedTheme: 'dark',
  setTheme: () => undefined,
  palette: DEFAULT_PALETTE,
  setPalette: () => undefined,
  showIosBanner: false,
  dismissIosBanner: () => undefined,
  iosGuideOpen: false,
  setIosGuideOpen: () => undefined,
  swUpdateAvailable: false,
  swUpdating: false,
  applySwUpdate: async () => undefined,
  checkForSwUpdate: async () => undefined,
  checkAndApplyUpdate: async () => ({ status: 'up-to-date', version: __APP_VERSION__ }),
});

export function usePwa(): PwaState {
  return useContext(PwaContext);
}
