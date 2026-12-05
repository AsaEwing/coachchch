// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { lazy, Suspense, useMemo, useState } from 'react';
import { Link } from 'wouter';
import type { Formula } from '../../domain/e1rm';
import { exerciseName } from '../../domain/library';
import { exerciseHistory, type TrendPoint } from '../../domain/progress';
import { formatDate, formatNumber, formatShortDate, useI18n } from '../../i18n';
import { Field, Select } from '../../ui/Field';
import { useStoredSettings } from '../app/repo';
import { useLibrary } from '../exercises/library';
import { inUnit, showWeight } from './format';
import type { ChartPoint } from './TrendChart';
import { useTraineeData } from './useTraineeData';

const TrendChart = lazy(() => import('./TrendChart'));

type Metric = 'e1rm' | 'bestLoad' | 'volume';
type FormulaChoice = 'settings' | Formula;

/** e1RM, best load and volume over time for one exercise (§5.5 PR-1, §7.3). */
export function ExerciseTrend({
  traineeId,
  exerciseId,
}: {
  traineeId: string;
  exerciseId: string;
}) {
  const { t, locale } = useI18n();
  const settings = useStoredSettings();
  const { byId } = useLibrary();
  const data = useTraineeData(traineeId);
  const [metric, setMetric] = useState<Metric>('e1rm');
  const [formula, setFormula] = useState<FormulaChoice>('settings');
  const exercise = byId.get(exerciseId);

  const settingsFormula = settings?.e1rmFormula;
  const useRpe = settings?.e1rmUseRpe ?? true;
  const points: TrendPoint[] = useMemo(() => {
    const loadType = exercise?.loadType ?? 'load';
    return data?.trainee && settingsFormula
      ? exerciseHistory(data.sessions, data.trainee, exerciseId, loadType, {
          formula: formula === 'settings' ? settingsFormula : formula,
          useRpe,
        })
      : [];
  }, [data, settingsFormula, exerciseId, exercise, formula, useRpe]);

  const unit = settings?.displayUnit ?? 'kg';
  const chartPoints: ChartPoint[] = useMemo(
    () =>
      points.map((p) => {
        const kg = metric === 'e1rm' ? p.e1rmKg : metric === 'bestLoad' ? p.bestLoadKg : p.volumeKg;
        return {
          label: formatShortDate(p.date, locale),
          value: kg === null ? null : inUnit(kg, unit),
          hollow: metric === 'e1rm' && p.lowConfidence,
          record: metric === 'e1rm' && p.isPr,
        };
      }),
    [points, metric, locale, unit],
  );

  if (data === undefined || !settings)
    return <p className="p-4 text-slate-400">{t('common.loading')}</p>;
  if (!data.trainee) return <p className="p-4 text-slate-400">{t('trainee.notFound')}</p>;

  const name = exercise ? exerciseName(exercise, locale) : exerciseId;
  const metricLabel = `${t(`progress.metric.${metric}`)}（${unit}）`;
  const best = points.reduce<number | null>(
    (m, p) => (p.bestLoadKg !== null && (m === null || p.bestLoadKg > m) ? p.bestLoadKg : m),
    null,
  );
  const hasE1rm = points.some((p) => p.e1rmKg !== null);

  return (
    <div className="flex flex-col gap-4 p-4">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href={`/trainees/${traineeId}/progress`}
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          ← {t('progress.title')}
        </Link>
        <h2 className="min-w-0 truncate text-xl font-semibold">{name}</h2>
      </div>
      {best !== null && (
        <p className="text-slate-300">
          {t('progress.bestLoad')} {showWeight(best, unit, locale)}
        </p>
      )}

      <div className="flex flex-wrap gap-3">
        <div className="min-w-40 flex-1">
          <Field label={t('progress.metric')}>
            {(id) => (
              <Select id={id} value={metric} onChange={(e) => setMetric(e.target.value as Metric)}>
                {(['e1rm', 'bestLoad', 'volume'] as const).map((m) => (
                  <option key={m} value={m}>
                    {t(`progress.metric.${m}`)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        </div>
        {metric === 'e1rm' && (
          <div className="min-w-40 flex-1">
            <Field label={t('progress.formula')}>
              {(id) => (
                <Select
                  id={id}
                  value={formula}
                  onChange={(e) => setFormula(e.target.value as FormulaChoice)}
                >
                  {(['settings', 'epley', 'brzycki', 'average'] as const).map((f) => (
                    <option key={f} value={f}>
                      {t(`progress.formula.${f}`)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
          </div>
        )}
      </div>

      {points.length === 0 || (metric === 'e1rm' && !hasE1rm) ? (
        <p className="text-slate-400">{t('progress.noPoints')}</p>
      ) : (
        <>
          <Suspense fallback={<div className="h-64" />}>
            <TrendChart points={chartPoints} label={metricLabel} />
          </Suspense>
          {metric === 'e1rm' && <p className="text-xs text-slate-400">{t('progress.legend')}</p>}
          <table className="w-full text-sm">
            <caption className="sr-only">{metricLabel}</caption>
            <thead>
              <tr className="text-slate-400">
                <th scope="col" className="px-2 py-1 text-left font-normal">
                  {t('session.date')}
                </th>
                <th scope="col" className="px-2 py-1 text-right font-normal">
                  {metricLabel}
                </th>
              </tr>
            </thead>
            <tbody>
              {points
                .map((p, i) => ({ p, c: chartPoints[i]! }))
                .reverse()
                .map(({ p, c }) => (
                  <tr key={p.sessionId} className="border-t border-slate-800">
                    <td className="px-2 py-1">
                      <Link
                        href={`/sessions/${p.sessionId}`}
                        className="underline-offset-4 hover:underline"
                      >
                        {formatDate(p.date, locale)}
                      </Link>
                    </td>
                    <td className="px-2 py-1 text-right tabular-nums">
                      {c.value === null
                        ? '—'
                        : `${c.hollow ? '≈' : ''}${formatNumber(c.value, locale, 1)}`}
                      {c.record && (
                        <span className="ml-2 rounded bg-[var(--accent)] px-1.5 text-xs font-bold text-[var(--on)]">
                          PR
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}
    </div>
  );
}
