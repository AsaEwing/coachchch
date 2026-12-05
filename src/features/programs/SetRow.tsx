// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import {
  formatRepsRange,
  parseRepsRange,
  type SlotIntensityMode,
  type SlotLoadMode,
} from '../../domain/program-ops';
import type { LoadType } from '../../domain/schema/exercise';
import { SetType, type PlannedSet, type PlannedTarget } from '../../domain/schema/program';
import type { DistanceUnit } from '../../domain/units';
import { useI18n } from '../../i18n';
import { Field, NumberInput, Select, TextInput } from '../../ui/Field';
import { parseNumber } from '../../ui/input';

export interface PctPreview {
  text: string | null;
  clamped: boolean;
}

const cellInputClass =
  'h-10 w-full min-w-0 rounded-lg border border-[var(--line)] bg-[var(--inset)] px-1.5 text-center text-sm text-[var(--text)] tabular-nums placeholder:text-[var(--muted)] focus:border-[var(--accent)] focus:outline-none';

function CompactNumberInput({
  value,
  onValueChange,
  decimal = false,
  placeholder,
  ariaLabel,
}: {
  value: number | null;
  onValueChange: (value: number | null) => void;
  decimal?: boolean;
  placeholder?: string;
  ariaLabel: string;
}) {
  const [text, setText] = useState(value === null ? '' : String(value));
  if (parseNumber(text) !== value && !(text.trim() !== '' && parseNumber(text) === undefined)) {
    setText(value === null ? '' : String(value));
  }
  return (
    <input
      type="text"
      inputMode={decimal ? 'decimal' : 'numeric'}
      aria-label={ariaLabel}
      placeholder={placeholder}
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseNumber(e.target.value);
        if (n !== undefined && n !== value) onValueChange(n);
      }}
      onBlur={() => {
        if (parseNumber(text) === undefined) setText(value === null ? '' : String(value));
      }}
      className={cellInputClass}
    />
  );
}

/** Free-text reps field: "8" or "8-10" (§5.3 PG-4). */
function RepsInput({
  ariaLabel,
  value,
  onChange,
}: {
  ariaLabel: string;
  value: PlannedTarget['reps'];
  onChange: (reps: PlannedTarget['reps']) => void;
}) {
  const [text, setText] = useState(formatRepsRange(value));
  const parsed = parseRepsRange(text);
  return (
    <input
      type="text"
      inputMode="text"
      aria-label={ariaLabel}
      placeholder="8-10"
      value={text}
      aria-invalid={parsed === undefined}
      onChange={(e) => {
        setText(e.target.value);
        const next = parseRepsRange(e.target.value);
        if (next !== undefined) onChange(next);
      }}
      onBlur={() => parsed === undefined && setText(formatRepsRange(value))}
      className={`${cellInputClass} aria-[invalid=true]:border-rose-400`}
    />
  );
}

/**
 * Compact single-row planned set (M11 B2):
 * grid 36px | 1fr | 1fr | 56px | 36px (or 4 cols when slot intensity is "none").
 * Tapping the set number expands per-set overrides (type, per-set rest, note).
 */
export function SetRow({
  set,
  displayNumber,
  loadType,
  loadMode,
  intensityMode,
  slotRestSec,
  pctPreview,
  onChange,
  onRemove,
  canRemove,
}: {
  set: PlannedSet;
  /** Working-set display number (1, 2, 3…); ignored for warm-up sets which show "熱". */
  displayNumber: number;
  loadType: LoadType;
  loadMode: SlotLoadMode;
  intensityMode: SlotIntensityMode;
  slotRestSec: number | null;
  pctPreview: (pct: number) => PctPreview;
  onChange: (fn: (set: PlannedSet) => PlannedSet) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const { t } = useI18n();
  const [expanded, setExpanded] = useState(false);
  const target = set.target;
  const update = (patch: Partial<PlannedTarget>) =>
    onChange((s) => ({ ...s, target: { ...s.target, ...patch } }));

  const isWarmup = set.type === 'warmup';
  const hasLoad = loadType === 'load' || loadType === 'bw_plus' || loadType === 'assisted';
  const isTime = loadType === 'time';
  const isDistance = loadType === 'distance';
  const loadLabel =
    loadType === 'bw_plus'
      ? t('set.added')
      : loadType === 'assisted'
        ? t('set.assist')
        : t('set.load');

  const preview = loadMode === 'pct' && target.pct1RM !== null ? pctPreview(target.pct1RM) : null;

  const badgeText = isWarmup
    ? t('set.warmupShort')
    : set.type === 'drop'
      ? `${displayNumber}↓`
      : set.type === 'failure'
        ? `${displayNumber}!`
        : String(displayNumber);

  const hasCustomOverride =
    (slotRestSec !== null && target.restSec !== null && target.restSec !== slotRestSec) ||
    target.note.trim() !== '';

  const gridCols =
    intensityMode !== 'none'
      ? 'grid-cols-[36px_minmax(0,1fr)_minmax(0,1fr)_56px_36px]'
      : 'grid-cols-[36px_minmax(0,1fr)_minmax(0,1fr)_36px]';

  const customRestValue =
    slotRestSec !== null && target.restSec === slotRestSec ? null : target.restSec;

  return (
    <li className="flex flex-col gap-1.5">
      <div className={`grid ${gridCols} items-center gap-1.5`}>
        <button
          type="button"
          data-touch-exception="program-set-control"
          aria-expanded={expanded}
          aria-label={t('set.expandSettings', { n: set.index })}
          onClick={() => setExpanded((o) => !o)}
          className={`relative inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-lg border text-sm font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 ${
            expanded
              ? 'border-sky-400 bg-sky-500/20'
              : 'border-slate-700 bg-slate-900 hover:bg-slate-800'
          } ${isWarmup ? 'text-amber-300' : 'text-slate-200'}`}
        >
          {badgeText}
          {hasCustomOverride && (
            <span
              aria-hidden="true"
              className="absolute top-1 right-1 size-1.5 rounded-full bg-sky-400"
            />
          )}
        </button>

        <div className="min-w-0">
          {!isTime && !isDistance ? (
            <RepsInput
              ariaLabel={t('set.reps')}
              value={target.reps}
              onChange={(reps) => update({ reps })}
            />
          ) : (
            <CompactNumberInput
              ariaLabel={t('set.duration')}
              placeholder="—"
              value={target.durationSec ?? null}
              onValueChange={(v) =>
                update({ durationSec: v === null ? null : Math.max(0, Math.round(v)) })
              }
            />
          )}
        </div>

        <div className="min-w-0">
          {isDistance ? (
            <div className="flex min-w-0 gap-1">
              <CompactNumberInput
                decimal
                ariaLabel={t('set.distance')}
                placeholder="—"
                value={target.distance?.value ?? null}
                onValueChange={(v) =>
                  update({
                    distance: v === null ? null : { value: v, unit: target.distance?.unit ?? 'km' },
                  })
                }
              />
              <select
                aria-label={`${t('set.distance')} unit`}
                value={target.distance?.unit ?? 'km'}
                onChange={(e) =>
                  update({
                    distance: {
                      value: target.distance?.value ?? 0,
                      unit: e.target.value as DistanceUnit,
                    },
                  })
                }
                className="h-10 w-12 shrink-0 rounded-lg border border-slate-700 bg-slate-900 px-1 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
              >
                <option value="km">km</option>
                <option value="m">m</option>
                <option value="mi">mi</option>
              </select>
            </div>
          ) : hasLoad && loadMode !== 'none' ? (
            <CompactNumberInput
              decimal
              ariaLabel={loadLabel}
              placeholder={loadMode === 'pct' ? '%' : '—'}
              value={loadMode === 'pct' ? target.pct1RM : (target.load?.value ?? null)}
              onValueChange={(v) => {
                if (loadMode === 'pct') {
                  update({ pct1RM: v !== null && v > 0 && v <= 200 ? v : null, load: null });
                } else {
                  update({
                    pct1RM: null,
                    load: v === null ? null : { value: Math.max(0, v), unit: loadMode },
                  });
                }
              }}
            />
          ) : (
            <div className="flex h-10 items-center justify-center rounded-lg border border-slate-800 bg-slate-900/50 text-xs text-slate-400">
              {loadType === 'bodyweight' ? 'BW' : '—'}
            </div>
          )}
        </div>

        {intensityMode !== 'none' && (
          <div className="min-w-0">
            {isWarmup ? (
              <div className="flex h-10 items-center justify-center text-sm text-slate-400">—</div>
            ) : intensityMode === 'rpe' ? (
              <CompactNumberInput
                decimal
                ariaLabel="RPE"
                placeholder="8"
                value={target.rpe}
                onValueChange={(v) => update({ rpe: v !== null && v >= 1 && v <= 10 ? v : null })}
              />
            ) : (
              <CompactNumberInput
                ariaLabel="RIR"
                placeholder="2"
                value={target.rir}
                onValueChange={(v) => update({ rir: v !== null && v >= 0 ? Math.round(v) : null })}
              />
            )}
          </div>
        )}

        <button
          type="button"
          data-touch-exception="program-set-control"
          aria-label={t('set.remove')}
          disabled={!canRemove}
          onClick={onRemove}
          className="inline-flex h-10 w-9 shrink-0 items-center justify-center rounded-lg text-base text-slate-400 hover:bg-slate-700 hover:text-slate-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-30"
        >
          ×
        </button>
      </div>

      {preview && (
        <p className={`pl-10 text-xs ${preview.clamped ? 'text-amber-300' : 'text-sky-200'}`}>
          {preview.text ? t('set.pctResult', { load: preview.text }) : t('set.no1rm')}
          {preview.clamped && `（${t('set.clamped')}）`}
        </p>
      )}

      {expanded && (
        <div className="flex flex-col gap-2 rounded-lg border border-slate-700 bg-slate-900/80 p-2.5">
          <div className="grid grid-cols-2 gap-2">
            <Field label={t('set.type')}>
              {(id) => (
                <Select
                  id={id}
                  value={set.type}
                  onChange={(e) => onChange((s) => ({ ...s, type: e.target.value as SetType }))}
                  className="min-w-0 text-sm"
                >
                  {SetType.options.map((st) => (
                    <option key={st} value={st}>
                      {t(`set.type.${st}`)}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label={t('set.rest')}>
              {(id) => (
                <NumberInput
                  id={id}
                  value={customRestValue}
                  placeholder={
                    slotRestSec !== null ? t('set.inheritRest', { sec: slotRestSec }) : '—'
                  }
                  onValueChange={(v) =>
                    update({
                      restSec: v === null ? slotRestSec : Math.max(0, Math.round(v)),
                    })
                  }
                  className="min-w-0 text-sm"
                />
              )}
            </Field>
          </div>
          <TextInput
            aria-label={t('set.note')}
            placeholder={t('set.note')}
            value={target.note}
            onChange={(e) => update({ note: e.target.value })}
            className="min-w-0 text-sm"
          />
        </div>
      )}
    </li>
  );
}
