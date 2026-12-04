// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useEffect, useMemo, type ReactNode } from 'react';
import { I18nContext } from './context';
import { detectLocale, translate, type Locale, type MessageKey, type Params } from './dictionary';

export function I18nProvider({ locale, children }: { locale?: Locale; children: ReactNode }) {
  const active = locale ?? detectLocale(navigator.languages ?? [navigator.language]);
  useEffect(() => {
    document.documentElement.lang = active === 'zh-TW' ? 'zh-Hant-TW' : 'en';
  }, [active]);
  const value = useMemo(
    () => ({
      locale: active,
      t: (key: MessageKey, params?: Params) => translate(active, key, params),
    }),
    [active],
  );
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}
