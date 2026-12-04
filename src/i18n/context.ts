// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { createContext, useContext } from 'react';
import { DEFAULT_LOCALE, translate, type Locale, type MessageKey } from './dictionary';

export interface I18nValue {
  locale: Locale;
  t: (key: MessageKey) => string;
}

export const I18nContext = createContext<I18nValue>({
  locale: DEFAULT_LOCALE,
  t: (key) => translate(DEFAULT_LOCALE, key),
});

export function useI18n(): I18nValue {
  return useContext(I18nContext);
}
