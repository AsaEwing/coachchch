// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { MuscleWeeks } from '../../domain/progress';
import { formatNumber, formatShortDate, useI18n, type MessageKey } from '../../i18n';

/** Completed working sets per primary muscle per week (§5.5 PR-4). */
export function MuscleWeekTable({ data }: { data: MuscleWeeks }) {
  const { t, locale } = useI18n();
  const rows = [...data.rows.entries()].sort(
    (a, b) => b[1].reduce((x, y) => x + y, 0) - a[1].reduce((x, y) => x + y, 0),
  );
  return (
    <section aria-labelledby="muscle-weeks" className="flex flex-col gap-2">
      <h3 id="muscle-weeks" className="text-lg font-semibold">
        {t('progress.muscleWeeks')}
      </h3>
      {rows.length === 0 ? (
        <p className="text-slate-400">{t('progress.noMuscleData')}</p>
      ) : (
        <div
          // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
          tabIndex={0}
          className="overflow-x-auto rounded focus-visible:outline-2 focus-visible:outline-sky-400"
        >
          <table className="w-full text-sm">
            <thead>
              <tr className="text-slate-400">
                <th scope="col" className="px-2 py-1 text-left font-normal">
                  {t('progress.muscle')}
                </th>
                {/* Newest week first, so the current week stays visible on narrow screens. */}
                {[...data.weeks].reverse().map((w) => (
                  <th key={w} scope="col" className="px-2 py-1 text-right font-normal tabular-nums">
                    {formatShortDate(w, locale)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map(([muscle, counts]) => (
                <tr key={muscle} className="border-t border-slate-800">
                  <th
                    scope="row"
                    className="sticky left-0 bg-slate-900 px-2 py-1 text-left font-normal whitespace-nowrap"
                  >
                    {t(`muscle.${muscle}` as MessageKey)}
                  </th>
                  {counts
                    .map((n, i) => ({ n, week: data.weeks[i] }))
                    .reverse()
                    .map(({ n, week }) => (
                      <td
                        key={week}
                        className={`px-2 py-1 text-right tabular-nums ${n ? '' : 'text-slate-600'}`}
                      >
                        {formatNumber(n, locale, 0)}
                      </td>
                    ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
