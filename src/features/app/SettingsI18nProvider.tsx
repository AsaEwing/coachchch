// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { ReactNode } from 'react';
import { I18nProvider, useDeviceLocale, type Locale } from '../../i18n';
import { useStoredSettings } from './repo';

/** Keeps the active UI language synchronized with stored settings.locale or pre-onboarding choice (§5.6 SE-1, M13 A1). */
export function SettingsI18nProvider({
  defaultLocale,
  children,
}: {
  defaultLocale?: Locale;
  children: ReactNode;
}) {
  const settings = useStoredSettings();
  const deviceLocale = useDeviceLocale();
  return (
    <I18nProvider locale={settings?.locale ?? deviceLocale ?? defaultLocale}>
      {children}
    </I18nProvider>
  );
}
