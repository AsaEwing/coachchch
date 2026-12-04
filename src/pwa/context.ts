// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { createContext, useContext } from 'react';
import type { PersistResult } from './persist';
import type { PlatformSummary } from './platform';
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
  showIosBanner: boolean;
  dismissIosBanner: () => void;
  iosGuideOpen: boolean;
  setIosGuideOpen: (open: boolean) => void;
}

export const PwaContext = createContext<PwaState>({
  persistStatus: 'unsupported',
  standalone: false,
  iosSafari: false,
  platform: 'Other',
  theme: 'system',
  resolvedTheme: 'dark',
  setTheme: () => undefined,
  showIosBanner: false,
  dismissIosBanner: () => undefined,
  iosGuideOpen: false,
  setIosGuideOpen: () => undefined,
});

export function usePwa(): PwaState {
  return useContext(PwaContext);
}
