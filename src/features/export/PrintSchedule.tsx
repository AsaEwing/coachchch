// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect } from 'react';
import { Link } from 'wouter';
import { buildSchedule, type ScheduleScope } from '../../export/schedule';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { useRepo } from '../app/repo';
import './print.css';
import { useScheduleContext } from './useScheduleContext';

/**
 * Print layout of a program (§8.3): the browser's print dialog saves it as
 * PDF. Opens the dialog once the page is ready.
 */
export function PrintSchedule({
  programId,
  scope,
  autoPrint = true,
}: {
  programId: string;
  scope: ScheduleScope;
  autoPrint?: boolean;
}) {
  const { t } = useI18n();
  const repo = useRepo();
  const program = useLiveQuery(
    async () => (await repo.get('programs', programId)) ?? null,
    [repo, programId],
  );
  const ctx = useScheduleContext(program);
  const schedule = program && ctx ? buildSchedule(program, scope, ctx) : null;
  // A week or day that no longer exists (old link, deleted elsewhere) has nothing to print.
  const ready = !!schedule && schedule.days.length > 0;

  useEffect(() => {
    if (!ready || !autoPrint) return;
    // Let the layout settle before the dialog takes a snapshot of the page.
    const id = window.setTimeout(() => window.print(), 300);
    return () => window.clearTimeout(id);
  }, [ready, autoPrint]);

  if (program === null) return <p className="p-4 text-slate-400">{t('program.notFound')}</p>;
  if (!program || !schedule) return <p className="p-4 text-slate-400">{t('common.loading')}</p>;
  if (!ready)
    return (
      <div className="flex flex-col gap-2 p-4">
        <p className="text-slate-400">{t('export.nothingToPrint')}</p>
        <Link
          href={`/programs/${program.id}`}
          className="inline-flex min-h-11 items-center self-start rounded-lg px-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          ← {t('export.back')}
        </Link>
      </div>
    );

  return (
    <div className="print-page flex flex-col gap-4 p-2 sm:p-4">
      <div className="no-print flex flex-wrap items-center gap-2">
        <Link
          href={`/programs/${program.id}`}
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          ← {t('export.back')}
        </Link>
        <span className="mr-auto" />
        <Button variant="primary" onClick={() => window.print()}>
          {t('export.printNow')}
        </Button>
        <p className="w-full text-xs text-slate-400">{t('export.printHint')}</p>
      </div>

      <article className="print-sheet rounded-lg bg-white p-3 text-slate-900 sm:p-6">
        <header className="mb-4">
          <h2 className="text-2xl font-bold">{schedule.title}</h2>
          <p className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-slate-600">
            {schedule.meta.map((item) => (
              <span key={item} className="whitespace-nowrap">
                {item}
              </span>
            ))}
          </p>
        </header>
        {schedule.days.map((day) => (
          <section key={day.id} className="print-day mb-6 last:mb-0">
            <h3 className="mb-1 bg-sky-100 px-2 py-1 text-lg font-bold">{day.title}</h3>
            {day.note && <p className="mb-1 text-sm text-slate-600">{day.note}</p>}
            {day.rows.length === 0 ? (
              <p className="text-slate-500">—</p>
            ) : (
              <div className="overflow-x-auto print:overflow-visible">
                <table className="w-full border-collapse text-sm">
                  <thead className="border-l-4 border-l-transparent">
                    <tr className="border-b-2 border-b-slate-400 text-left">
                      <th className="w-10 py-1 pr-2 pl-1.5 whitespace-nowrap">#</th>
                      <th className="min-w-28 py-1 pr-2 whitespace-nowrap">
                        {t('export.md.exercise')}
                      </th>
                      <th className="py-1 pr-2 whitespace-nowrap">{t('export.col.sets')}</th>
                      <th className="py-1 pr-2 whitespace-nowrap">{t('set.load')}</th>
                      <th className="py-1 pr-2 whitespace-nowrap">{t('export.col.effort')}</th>
                      <th className="py-1 whitespace-nowrap">{t('export.col.rest')}</th>
                    </tr>
                  </thead>
                  {day.rows.map((row) => (
                    <tbody
                      key={row.label}
                      className={`print-row border-b border-l-4 border-b-slate-300 ${row.superset ? 'border-l-sky-600' : 'border-l-transparent'}`}
                    >
                      {row.groups.map((g, i) => (
                        <tr key={i} className="align-top">
                          {i === 0 && (
                            <>
                              <td
                                rowSpan={row.groups.length}
                                className="py-1 pr-2 pl-1.5 font-bold whitespace-nowrap"
                              >
                                {row.label}
                              </td>
                              <td rowSpan={row.groups.length} className="min-w-28 py-1 pr-2">
                                <div className="font-semibold">{row.name}</div>
                                {row.altName && (
                                  <div className="text-xs text-slate-500">{row.altName}</div>
                                )}
                                {row.note && (
                                  <div className="text-xs text-slate-600">{row.note}</div>
                                )}
                              </td>
                            </>
                          )}
                          <td className="py-1 pr-2 whitespace-nowrap">{g.sets}</td>
                          <td className="py-1 pr-2">{g.load}</td>
                          <td className="py-1 pr-2 whitespace-nowrap">{g.effort}</td>
                          <td className="py-1 whitespace-nowrap">{g.rest}</td>
                        </tr>
                      ))}
                    </tbody>
                  ))}
                </table>
              </div>
            )}
          </section>
        ))}
      </article>
    </div>
  );
}
