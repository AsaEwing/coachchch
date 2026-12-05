// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export { I18nProvider } from './I18nProvider';
export { useI18n } from './context';
export {
  getDeviceLocale,
  LOCALE_STORAGE_KEY,
  setDeviceLocale,
  useDeviceLocale,
} from './device-locale';
export { detectLocale, translate, type Locale, type MessageKey, type Params } from './dictionary';
export {
  formatDate,
  formatDateTime,
  formatNumber,
  formatPercent,
  formatShortDate,
  formatWeight,
} from './format';
