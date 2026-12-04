// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { Estimate } from '../../domain/e1rm';
import type { EquipmentProfile } from '../../domain/schema/equipment';
import type { LoadType } from '../../domain/schema/exercise';
import type { LoggedSet } from '../../domain/schema/session';
import { stepLoad, summarizeSets, type PrKind } from '../../domain/session-ops';
import type { WeightUnit } from '../../domain/units';
import { useI18n } from '../../i18n';
import { showWeight } from '../progress/format';
import { Button } from '../../ui/Button';
import { NumberInput, StepperInput } from '../../ui/Field';

/**
 * One set while training: target shown, actual values pre-filled, one tap on
 * the big check to complete (§5.4 LG-2, LG-3).
 */
export function LoggedSetRow({
  set,
  index,
  loadType,
  profile,
  defaultUnit,
  isNext,
  prs,
  e1rm,
  onChange,
  onToggle,
  onRemove,
}: {
  set: LoggedSet;
  index: number;
  loadType: LoadType;
  profile: EquipmentProfile | null;
  defaultUnit: WeightUnit;
  isNext: boolean;
  prs: PrKind[] | undefined;
  /** e1RM of this set once completed (§7.3). */
  e1rm?: Estimate;
  onChange: (fn: (set: LoggedSet) => LoggedSet) => void;
  onToggle: () => void;
  onRemove: () => void;
}) {
  const { t, locale } = useI18n();
  const a = set.actual;
  const hasLoad = loadType === 'load' || loadType === 'bw_plus' || loadType === 'assisted';
  const hasReps = loadType !== 'time' && loadType !== 'distance';
  const unit: WeightUnit = a.load?.unit ?? set.target?.load?.unit ?? profile?.unit ?? defaultUnit;
  const actual = (patch: Partial<LoggedSet['actual']>) =>
    onChange((s) => ({ ...s, actual: { ...s.actual, ...patch } }));
  const loadLabel =
    loadType === 'bw_plus'
      ? t('set.added')
      : loadType === 'assisted'
        ? t('set.assist')
        : t('set.load');

  return (
    <li
      aria-label={t('set.number', { n: index })}
      className={`flex flex-col gap-2 rounded-lg border p-2 ${set.completed ? 'border-emerald-700 bg-emerald-950/40' : isNext ? 'border-sky-400' : 'border-slate-700'}`}
    >
      <div className="flex items-center gap-2 text-sm">
        <span className="font-semibold">{t('set.number', { n: index })}</span>
        {set.type !== 'working' && (
          <span className="rounded bg-slate-700 px-1.5 text-xs">{t(`set.type.${set.type}`)}</span>
        )}
        {prs?.map((kind) => (
          <span key={kind} className="rounded bg-amber-400 px-1.5 text-xs font-bold text-slate-950">
            {t(`session.pr.${kind}`)}
          </span>
        ))}
        {set.target &&
          (set.target.reps !== null ||
            set.target.load ||
            set.target.durationSec ||
            set.target.distance) && (
            <span className="truncate text-xs text-slate-400">
              {t('session.target')} {summarizeSets([{ ...set, actual: set.target }])}
              {set.target.rpe !== null && ` @${set.target.rpe}`}
            </span>
          )}
        <span className="ml-auto" />
        {e1rm && (
          <span className="shrink-0 text-xs text-slate-400 tabular-nums">
            e1RM {e1rm.lowConfidence ? '≈' : ''}
            {showWeight(e1rm.kg, defaultUnit, locale)}
          </span>
        )}
        <Button variant="ghost" aria-label={t('set.remove')} onClick={onRemove}>
          ✕
        </Button>
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {hasLoad && (
          <div className="flex min-w-0 flex-[2_1_11rem] flex-col gap-1">
            <span className="text-xs text-slate-400">
              {loadLabel}（{unit}）
            </span>
            <StepperInput
              label={`${loadLabel}（${unit}）`}
              decimal
              value={a.load?.value ?? null}
              onValueChange={(v) =>
                actual({ load: v === null ? null : { value: Math.max(0, v), unit } })
              }
              onStep={(dir) => stepLoad(a.load?.value ?? 0, unit, profile, dir)}
              decrementLabel={t('session.decrease', { what: loadLabel })}
              incrementLabel={t('session.increase', { what: loadLabel })}
            />
          </div>
        )}
        {hasReps && (
          <div className="flex min-w-0 flex-[1_1_9rem] flex-col gap-1">
            <span className="text-xs text-slate-400">{t('set.reps')}</span>
            <StepperInput
              label={t('set.reps')}
              value={a.reps}
              onValueChange={(v) =>
                actual({ reps: v === null ? null : Math.max(0, Math.round(v)) })
              }
              onStep={(dir) => Math.max(0, (a.reps ?? 0) + dir)}
              decrementLabel={t('session.decrease', { what: t('set.reps') })}
              incrementLabel={t('session.increase', { what: t('set.reps') })}
            />
          </div>
        )}
        {loadType === 'distance' && (
          <label className="flex w-28 flex-col gap-1 text-xs text-slate-400">
            {t('set.distance')}（{a.distance?.unit ?? 'km'}）
            <NumberInput
              decimal
              value={a.distance?.value ?? null}
              onValueChange={(v) =>
                actual({
                  distance:
                    v === null ? null : { value: Math.max(0, v), unit: a.distance?.unit ?? 'km' },
                })
              }
            />
          </label>
        )}
        {(loadType === 'time' || loadType === 'distance') && (
          <label className="flex w-28 flex-col gap-1 text-xs text-slate-400">
            {t('set.duration')}
            <NumberInput
              value={a.durationSec ?? null}
              onValueChange={(v) =>
                actual({ durationSec: v === null ? null : Math.max(0, Math.round(v)) })
              }
            />
          </label>
        )}
        <label className="flex w-20 flex-col gap-1 text-xs text-slate-400">
          {'RPE'}
          <NumberInput
            decimal
            value={a.rpe}
            onValueChange={(v) => actual({ rpe: v !== null && v >= 1 && v <= 10 ? v : null })}
          />
        </label>
        <button
          type="button"
          aria-pressed={set.completed}
          aria-label={set.completed ? t('session.undo') : t('session.done')}
          onClick={onToggle}
          className={`ml-auto inline-flex size-14 shrink-0 items-center justify-center rounded-xl text-2xl font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${set.completed ? 'bg-emerald-500 text-slate-950' : 'bg-slate-700 text-slate-300 hover:bg-slate-600'}`}
        >
          ✓
        </button>
      </div>
    </li>
  );
}
