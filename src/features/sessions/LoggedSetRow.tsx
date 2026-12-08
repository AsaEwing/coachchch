// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import type { EquipmentProfile } from '../../domain/schema/equipment';
import type { LoadType } from '../../domain/schema/exercise';
import type { LoggedSet } from '../../domain/schema/session';
import { loadStepSize, stepLoad, type IntensityMode, type PrKind } from '../../domain/session-ops';
import type { WeightUnit } from '../../domain/units';
import { useI18n } from '../../i18n';

const cellInputClass =
  'h-10 w-full min-w-0 rounded-lg border border-[var(--line)] bg-[var(--inset)] px-1.5 text-center text-sm text-[var(--text)] tabular-nums placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none';

const cellHighlightClass =
  'h-10 w-full min-w-0 rounded-lg border border-[var(--accent)] bg-[var(--accent-dim)] px-1.5 text-center text-sm font-bold text-[var(--text)] tabular-nums placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none';

function CompactNumberInput({
  value,
  onValueChange,
  decimal = false,
  highlight = false,
  placeholder,
  ariaLabel,
  onFocus,
}: {
  value: number | null;
  onValueChange: (value: number | null) => void;
  decimal?: boolean;
  highlight?: boolean;
  placeholder?: string;
  ariaLabel: string;
  onFocus?: () => void;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? (value === null ? '' : String(value));

  return (
    <input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={shown}
      data-suggested={highlight ? 'true' : undefined}
      onFocus={onFocus}
      onChange={(e) => {
        const raw = e.target.value;
        setDraft(raw);
        if (raw.trim() === '') {
          onValueChange(null);
          return;
        }
        const n = Number(raw.replace(',', '.'));
        if (Number.isFinite(n)) onValueChange(n);
      }}
      onBlur={() => setDraft(null)}
      className={highlight ? cellHighlightClass : cellInputClass}
    />
  );
}

/**
 * Compact single-row set logger (M11 A3 & A4):
 * grid 40px | 1fr | 1fr | 56px | 44px (or 4 columns when intensity is disabled).
 * Tweak bar renders directly below the currently focused row only.
 */
export function LoggedSetRow({
  set,
  displayNumber,
  loadType,
  profile,
  defaultUnit,
  intensityMode,
  isNext,
  isFocused,
  prs,
  highlightLoad = false,
  highlightReps = false,
  onFocusRow,
  onChange,
  onToggle,
}: {
  set: LoggedSet;
  /** Working set sequence number (1, 2, 3...); ignored for warm-up sets which show "熱". */
  displayNumber: number;
  loadType: LoadType;
  profile: EquipmentProfile | null;
  defaultUnit: WeightUnit;
  intensityMode: IntensityMode;
  isNext: boolean;
  isFocused: boolean;
  prs: PrKind[] | undefined;
  highlightLoad?: boolean;
  highlightReps?: boolean;
  onFocusRow: () => void;
  onChange: (fn: (set: LoggedSet) => LoggedSet) => void;
  onToggle: () => void;
}) {
  const { t } = useI18n();
  const a = set.actual;
  const isWarmup = set.type === 'warmup';
  const hasLoad = loadType === 'load' || loadType === 'bw_plus' || loadType === 'assisted';
  const hasReps = loadType !== 'time' && loadType !== 'distance';
  const unit: WeightUnit = a.load?.unit ?? set.target?.load?.unit ?? profile?.unit ?? defaultUnit;
  const stepSize = loadStepSize(unit, profile);
  const actual = (patch: Partial<LoggedSet['actual']>) =>
    onChange((s) => ({ ...s, actual: { ...s.actual, ...patch } }));

  const loadLabel =
    loadType === 'bw_plus'
      ? t('set.added')
      : loadType === 'assisted'
        ? t('set.assist')
        : t('set.load');

  const gridCols =
    intensityMode !== 'none'
      ? 'grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)_56px_44px]'
      : 'grid-cols-[40px_minmax(0,1fr)_minmax(0,1fr)_44px]';

  const rowBadge = isWarmup
    ? t('set.warmupShort')
    : set.type === 'drop'
      ? `${displayNumber}↓`
      : set.type === 'failure'
        ? `${displayNumber}!`
        : String(displayNumber);

  const loadPlaceholder =
    set.target?.load != null
      ? String(set.target.load.value)
      : loadType === 'bodyweight'
        ? 'BW'
        : '—';
  const repsPlaceholder =
    hasReps && set.target?.reps != null
      ? String(set.target.reps)
      : loadType === 'time' && set.target?.durationSec != null
        ? String(set.target.durationSec)
        : '—';
  const intensityPlaceholder =
    intensityMode === 'rpe'
      ? set.target?.rpe != null
        ? String(set.target.rpe)
        : '8'
      : set.target?.rir != null
        ? String(set.target.rir)
        : '2';

  const showTweakBar = isFocused && (hasLoad || hasReps);

  return (
    <li
      aria-label={isWarmup ? t('set.type.warmup') : t('set.number', { n: displayNumber })}
      className="flex flex-col gap-1.5"
    >
      <div
        className={`grid ${gridCols} items-center gap-1.5 rounded-lg transition-opacity ${
          isNext && !set.completed ? 'ring-1 ring-sky-400/70' : ''
        }`}
      >
        <div
          className={`flex h-10 flex-col items-center justify-center text-sm font-semibold tabular-nums ${
            set.completed ? 'opacity-60' : ''
          } ${isWarmup ? 'text-amber-300' : 'text-slate-200'}`}
        >
          <span>{rowBadge}</span>
          {prs && prs.length > 0 && (
            <span className="rounded bg-amber-500/20 px-1 text-[10px] leading-tight font-bold text-amber-200">
              PR
            </span>
          )}
        </div>

        <div className={`min-w-0 ${set.completed ? 'opacity-60' : ''}`}>
          {hasLoad ? (
            <CompactNumberInput
              decimal
              highlight={highlightLoad}
              ariaLabel={`${loadLabel}（${unit}）`}
              placeholder={loadPlaceholder}
              value={a.load?.value ?? null}
              onFocus={onFocusRow}
              onValueChange={(v) =>
                actual({ load: v === null ? null : { value: Math.max(0, v), unit } })
              }
            />
          ) : loadType === 'distance' ? (
            <CompactNumberInput
              decimal
              ariaLabel={`${t('set.distance')}（${a.distance?.unit ?? 'km'}）`}
              placeholder={set.target?.distance ? String(set.target.distance.value) : '—'}
              value={a.distance?.value ?? null}
              onFocus={onFocusRow}
              onValueChange={(v) =>
                actual({
                  distance:
                    v === null ? null : { value: Math.max(0, v), unit: a.distance?.unit ?? 'km' },
                })
              }
            />
          ) : (
            <div className="flex h-10 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/50 text-xs text-slate-400">
              {loadPlaceholder}
            </div>
          )}
        </div>

        <div className={`min-w-0 ${set.completed ? 'opacity-60' : ''}`}>
          {hasReps ? (
            <CompactNumberInput
              highlight={highlightReps}
              ariaLabel={t('set.reps')}
              placeholder={repsPlaceholder}
              value={a.reps}
              onFocus={onFocusRow}
              onValueChange={(v) =>
                actual({ reps: v === null ? null : Math.max(0, Math.round(v)) })
              }
            />
          ) : (
            <CompactNumberInput
              ariaLabel={t('set.duration')}
              placeholder={repsPlaceholder}
              value={a.durationSec ?? null}
              onFocus={onFocusRow}
              onValueChange={(v) =>
                actual({ durationSec: v === null ? null : Math.max(0, Math.round(v)) })
              }
            />
          )}
        </div>

        {intensityMode !== 'none' && (
          <div className={`min-w-0 ${set.completed ? 'opacity-60' : ''}`}>
            {isWarmup ? (
              <div className="flex h-10 items-center justify-center text-sm text-slate-400">—</div>
            ) : intensityMode === 'rpe' ? (
              <CompactNumberInput
                decimal
                ariaLabel="RPE"
                placeholder={intensityPlaceholder}
                value={a.rpe}
                onFocus={onFocusRow}
                onValueChange={(v) => actual({ rpe: v !== null && v >= 1 && v <= 10 ? v : null })}
              />
            ) : (
              <CompactNumberInput
                ariaLabel="RIR"
                placeholder={intensityPlaceholder}
                value={a.rir ?? null}
                onFocus={onFocusRow}
                onValueChange={(v) => actual({ rir: v !== null && v >= 0 ? Math.round(v) : null })}
              />
            )}
          </div>
        )}

        <button
          type="button"
          data-touch-exception="session-check"
          aria-pressed={set.completed}
          aria-label={set.completed ? t('session.undo') : t('session.done')}
          onClick={onToggle}
          className={`inline-flex h-10 w-11 shrink-0 items-center justify-center rounded-lg text-lg font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
            set.completed
              ? 'bg-[var(--accent)] text-[var(--on)]'
              : 'border border-[var(--line2)] bg-[var(--inset)] text-[var(--muted)] hover:bg-[var(--bg)]'
          }`}
        >
          ✓
        </button>
      </div>

      {showTweakBar && (
        <div className="flex items-center gap-1.5 py-0.5">
          {hasLoad && (
            <div className="flex min-w-0 flex-1 items-center gap-1 rounded-lg border border-[var(--accent)] bg-[var(--inset)] px-1.5 py-1">
              <span className="shrink-0 text-xs font-medium text-[var(--text)]">
                {t('session.tweakWeight')}
              </span>
              <button
                type="button"
                data-touch-exception="tweak-btn"
                aria-label={t('session.decrease', { what: loadLabel })}
                onClick={() =>
                  actual({
                    load: { value: stepLoad(a.load?.value ?? 0, unit, profile, -1), unit },
                  })
                }
                className="inline-flex h-9 min-w-[50px] flex-1 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] px-1 text-[13px] font-medium text-[var(--text)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                −{stepSize}
              </button>
              <button
                type="button"
                data-touch-exception="tweak-btn"
                aria-label={t('session.increase', { what: loadLabel })}
                onClick={() =>
                  actual({
                    load: { value: stepLoad(a.load?.value ?? 0, unit, profile, 1), unit },
                  })
                }
                className="inline-flex h-9 min-w-[50px] flex-1 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] px-1 text-[13px] font-medium text-[var(--text)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                +{stepSize}
              </button>
            </div>
          )}
          {hasReps && (
            <div className="flex min-w-0 flex-1 items-center gap-1 rounded-lg border border-[var(--line2)] bg-[var(--inset)] px-1.5 py-1">
              <span className="shrink-0 text-xs font-medium text-[var(--text2)]">
                {t('session.tweakReps')}
              </span>
              <button
                type="button"
                data-touch-exception="tweak-btn"
                aria-label={t('session.decrease', { what: t('set.reps') })}
                onClick={() => actual({ reps: Math.max(0, (a.reps ?? 0) - 1) })}
                className="inline-flex h-9 min-w-[50px] flex-1 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] px-1 text-[13px] font-medium text-[var(--text)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                −1
              </button>
              <button
                type="button"
                data-touch-exception="tweak-btn"
                aria-label={t('session.increase', { what: t('set.reps') })}
                onClick={() => actual({ reps: (a.reps ?? 0) + 1 })}
                className="inline-flex h-9 min-w-[50px] flex-1 items-center justify-center rounded-md border border-[var(--line)] bg-[var(--surface)] px-1 text-[13px] font-medium text-[var(--text)] hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                +1
              </button>
            </div>
          )}
        </div>
      )}
    </li>
  );
}
