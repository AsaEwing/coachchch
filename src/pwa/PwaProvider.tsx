// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { PaletteId } from '../domain/theme-palettes';
import { PwaContext, type PersistStatus, type PwaState } from './context';
import { requestPersistentStorage, type PersistResult } from './persist';
import {
  detectPlatformSummary,
  dismissIosInstallPrompt,
  isIosSafari,
  isStandaloneMode,
  shouldShowIosInstallPrompt,
  type PlatformEnv,
} from './platform';
import {
  applySwUpdate,
  checkForSwUpdate,
  getSwUpdateSnapshot,
  runManualUpdateCheck,
  subscribeSwUpdate,
} from './sw-update';
import {
  applyTheme,
  readPalettePreference,
  readThemePreference,
  resolveTheme,
  savePalettePreference,
  saveThemePreference,
  systemPrefersLight,
  type ThemePreference,
} from './theme';

export function PwaProvider({
  children,
  persist = requestPersistentStorage,
  env,
}: {
  children: ReactNode;
  persist?: () => Promise<PersistResult>;
  env?: PlatformEnv;
}) {
  const [persistStatus, setPersistStatus] = useState<PersistStatus>('pending');
  const [standalone, setStandalone] = useState(() => isStandaloneMode(env));
  const [showIosBanner, setShowIosBanner] = useState(() => shouldShowIosInstallPrompt(env));
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [theme, setThemeState] = useState<ThemePreference>(() => readThemePreference(env?.storage));
  const [palette, setPaletteState] = useState<PaletteId>(() => readPalettePreference(env?.storage));
  const [prefersLight, setPrefersLight] = useState(() => systemPrefersLight(env?.matchMedia));
  const swUpdate = useSyncExternalStore(subscribeSwUpdate, getSwUpdateSnapshot);

  useEffect(() => {
    let alive = true;
    void persist()
      .then((result) => {
        if (alive) setPersistStatus(result);
      })
      .catch(() => {
        if (alive) setPersistStatus('denied');
      });
    return () => {
      alive = false;
    };
  }, [persist]);

  useEffect(() => {
    if (env || typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(display-mode: standalone)');
    const onChange = () => setStandalone(isStandaloneMode());
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, [env]);

  useEffect(() => {
    if (env || typeof window === 'undefined' || !window.matchMedia) return;
    const mql = window.matchMedia('(prefers-color-scheme: light)');
    const onChange = (e: MediaQueryListEvent) => setPrefersLight(e.matches);
    mql.addEventListener?.('change', onChange);
    return () => mql.removeEventListener?.('change', onChange);
  }, [env]);

  const resolvedTheme = useMemo(() => resolveTheme(theme, prefersLight), [theme, prefersLight]);

  useEffect(() => {
    applyTheme(theme, undefined, prefersLight, palette);
  }, [theme, prefersLight, palette]);

  const setTheme = useCallback(
    (preference: ThemePreference) => {
      saveThemePreference(preference, env?.storage);
      setThemeState(preference);
    },
    [env?.storage],
  );

  const setPalette = useCallback(
    (next: PaletteId) => {
      savePalettePreference(next, env?.storage);
      setPaletteState(next);
    },
    [env?.storage],
  );

  const dismissIosBanner = useCallback(() => {
    dismissIosInstallPrompt(env?.storage);
    setShowIosBanner(false);
  }, [env?.storage]);

  const iosSafari = useMemo(() => isIosSafari(env), [env]);
  const platform = useMemo(() => detectPlatformSummary(env), [env]);

  const value = useMemo<PwaState>(
    () => ({
      persistStatus,
      standalone,
      iosSafari,
      platform,
      theme,
      resolvedTheme,
      setTheme,
      palette,
      setPalette,
      showIosBanner,
      dismissIosBanner,
      iosGuideOpen,
      setIosGuideOpen,
      swUpdateAvailable: swUpdate.updateAvailable,
      swUpdating: swUpdate.updating,
      applySwUpdate,
      checkForSwUpdate,
      checkAndApplyUpdate: runManualUpdateCheck,
    }),
    [
      persistStatus,
      standalone,
      iosSafari,
      platform,
      theme,
      resolvedTheme,
      setTheme,
      palette,
      setPalette,
      showIosBanner,
      dismissIosBanner,
      iosGuideOpen,
      swUpdate.updateAvailable,
      swUpdate.updating,
    ],
  );

  return <PwaContext.Provider value={value}>{children}</PwaContext.Provider>;
}
