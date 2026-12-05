// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useI18n } from '../i18n';

/** Collapsible explanation of RPE & RIR (§5.3, §5.4, M11 A5 & B1). */
export function IntensityHelp({ showBeginnerTip = false }: { showBeginnerTip?: boolean }) {
  const { t } = useI18n();
  return (
    <div
      role="note"
      className="flex flex-col gap-1 rounded-lg border border-slate-700 bg-slate-900/90 p-3 text-xs leading-relaxed text-slate-200"
    >
      <p>{t('intensity.rpeDesc')}</p>
      <p>{t('intensity.rirDesc')}</p>
      <p className="font-medium text-sky-200">{t('intensity.conversion')}</p>
      {showBeginnerTip && <p className="text-amber-200">{t('intensity.beginnerTip')}</p>}
    </div>
  );
}
