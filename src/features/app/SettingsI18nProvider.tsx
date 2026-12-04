// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { ReactNode } from 'react';
import { I18nProvider, type Locale } from '../../i18n';
import { useStoredSettings } from './repo';

/** Keeps the active UI language synchronized with stored settings.locale (§5.6 SE-1). */
export function SettingsI18nProvider({
  defaultLocale,
  children,
}: {
  defaultLocale?: Locale;
  children: ReactNode;
}) {
  const settings = useStoredSettings();
  return <I18nProvider locale={settings?.locale ?? defaultLocale}>{children}</I18nProvider>;
}
