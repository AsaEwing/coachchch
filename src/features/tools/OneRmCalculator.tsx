// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import { calculate1rm, pctTable } from '../../domain/progress';
import type { WeightUnit } from '../../domain/units';
import { formatPercent, formatWeight, useI18n } from '../../i18n';
import { Field, NumberInput, Select } from '../../ui/Field';
import { useStoredSettings } from '../app/repo';

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Standalone 1RM calculator: both formulas and a 50–100 % table (§7.3). */
export function OneRmCalculator() {
  const { t, locale } = useI18n();
  const settings = useStoredSettings();
  const [weight, setWeight] = useState<number | null>(null);
  const [unit, setUnit] = useState<WeightUnit | null>(null);
  const [reps, setReps] = useState<number | null>(null);
  const [rpe, setRpe] = useState<number | null>(null);
  const shownUnit = unit ?? settings?.displayUnit ?? 'kg';
  const result =
    weight !== null && reps !== null ? calculate1rm(weight, Math.round(reps), rpe) : null;
  const formula = settings?.e1rmFormula ?? 'epley';
  const base = result
    ? formula === 'brzycki'
      ? (result.brzycki ?? result.epley)
      : result.epley
    : null;
  const fmt = (n: number | null) => (n === null ? '—' : formatWeight(round1(n), shownUnit, locale));

  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4">
      <h2 className="text-xl font-semibold">{t('calc.title')}</h2>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('set.load')}>
          {(id) => <NumberInput id={id} decimal value={weight} onValueChange={setWeight} />}
        </Field>
        <Field label={t('calc.unit')}>
          {(id) => (
            <Select
              id={id}
              value={shownUnit}
              onChange={(e) => setUnit(e.target.value as WeightUnit)}
            >
              <option value="kg">kg</option>
              <option value="lb">lb</option>
            </Select>
          )}
        </Field>
        <Field label={t('set.reps')}>
          {(id) => <NumberInput id={id} value={reps} onValueChange={setReps} />}
        </Field>
        <Field label="RPE">
          {(id) => (
            <NumberInput
              id={id}
              decimal
              value={rpe}
              onValueChange={(v) => setRpe(v !== null && v >= 1 && v <= 10 ? v : null)}
            />
          )}
        </Field>
      </div>

      {result ? (
        <>
          <dl className="grid grid-cols-3 gap-2 text-center" aria-live="polite">
            {(
              [
                ['Epley', result.epley],
                ['Brzycki', result.brzycki],
                [t('calc.average'), result.average],
              ] as const
            ).map(([label, value]) => (
              <div key={label} className="rounded-lg bg-slate-800 p-2">
                <dt className="text-xs text-slate-400">{label}</dt>
                <dd className="text-lg font-semibold tabular-nums">{fmt(value)}</dd>
              </div>
            ))}
          </dl>
          {result.lowConfidence && (
            <p className="text-sm text-amber-200">{t('calc.lowConfidence')}</p>
          )}
          <table className="w-full text-sm">
            <caption className="pb-1 text-left text-slate-400">
              {t('calc.table', { formula: formula === 'brzycki' ? 'Brzycki' : 'Epley' })}
            </caption>
            <tbody>
              {pctTable(base!)
                .reverse()
                .map((row) => (
                  <tr key={row.pct} className="border-t border-slate-800">
                    <th scope="row" className="px-2 py-1 text-left font-normal">
                      {formatPercent(row.pct, locale)}
                    </th>
                    <td className="px-2 py-1 text-right tabular-nums">{fmt(row.value)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      ) : (
        <p className="text-slate-400">{t('calc.empty')}</p>
      )}
    </div>
  );
}
