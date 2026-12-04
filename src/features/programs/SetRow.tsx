// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import { formatRepsRange, parseRepsRange } from '../../domain/program-ops';
import type { DistanceUnit } from '../../domain/units';
import type { LoadType } from '../../domain/schema/exercise';
import { SetType, type PlannedSet, type PlannedTarget } from '../../domain/schema/program';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { Field, NumberInput, Select, TextInput } from '../../ui/Field';
import { inputClass } from '../../ui/input';

type LoadMode = 'none' | 'kg' | 'lb' | 'pct';
type IntensityMode = 'none' | 'rpe' | 'rir';

export interface PctPreview {
  text: string | null;
  clamped: boolean;
}

function loadModeOf(t: PlannedTarget): LoadMode {
  if (t.pct1RM !== null) return 'pct';
  return t.load ? t.load.unit : 'none';
}

const intensityOf = (t: PlannedTarget): IntensityMode =>
  t.rpe !== null ? 'rpe' : t.rir !== null ? 'rir' : 'none';

/** Free-text reps field: "8" or "8-10" (§5.3 PG-4). */
function RepsInput({
  id,
  value,
  onChange,
}: {
  id: string;
  value: PlannedTarget['reps'];
  onChange: (reps: PlannedTarget['reps']) => void;
}) {
  const [text, setText] = useState(formatRepsRange(value));
  const parsed = parseRepsRange(text);
  return (
    <input
      id={id}
      type="text"
      inputMode="text"
      placeholder="8-10"
      value={text}
      aria-invalid={parsed === undefined}
      onChange={(e) => {
        setText(e.target.value);
        const next = parseRepsRange(e.target.value);
        if (next !== undefined) onChange(next);
      }}
      onBlur={() => parsed === undefined && setText(formatRepsRange(value))}
      className={`${inputClass} aria-[invalid=true]:border-rose-400`}
    />
  );
}

/** One planned set: type, reps, load or %1RM, RPE or RIR, rest, note (§5.3 PG-4, PG-5). */
export function SetRow({
  set,
  loadType,
  pctPreview,
  onChange,
  onRemove,
  canRemove,
}: {
  set: PlannedSet;
  loadType: LoadType;
  pctPreview: (pct: number) => PctPreview;
  onChange: (fn: (set: PlannedSet) => PlannedSet) => void;
  onRemove: () => void;
  canRemove: boolean;
}) {
  const { t } = useI18n();
  const target = set.target;
  const update = (patch: Partial<PlannedTarget>) =>
    onChange((s) => ({ ...s, target: { ...s.target, ...patch } }));
  // Local modes so clearing a value does not hide its input.
  const [mode, setMode] = useState<LoadMode>(() => loadModeOf(target));
  const [intensity, setIntensityMode] = useState<IntensityMode>(() => intensityOf(target));
  const hasLoad = loadType === 'load' || loadType === 'bw_plus' || loadType === 'assisted';
  const isTime = loadType === 'time';
  const isDistance = loadType === 'distance';
  const loadLabel =
    loadType === 'bw_plus'
      ? t('set.added')
      : loadType === 'assisted'
        ? t('set.assist')
        : t('set.load');
  const preview = mode === 'pct' && target.pct1RM !== null ? pctPreview(target.pct1RM) : null;

  function setLoadMode(next: LoadMode) {
    setMode(next);
    if (next === 'none') update({ load: null, pct1RM: null });
    else if (next === 'pct') update({ load: null, pct1RM: target.pct1RM ?? 75 });
    else update({ pct1RM: null, load: target.load ? { ...target.load, unit: next } : null });
  }

  function setIntensity(next: IntensityMode) {
    setIntensityMode(next);
    if (next === 'none') update({ rpe: null, rir: null });
    else if (next === 'rpe') update({ rir: null, rpe: target.rpe ?? 8 });
    else update({ rpe: null, rir: target.rir ?? 2 });
  }

  return (
    <li className="flex flex-col gap-2 rounded-lg border border-slate-700 p-2">
      <div className="flex items-center gap-2">
        <span className="w-14 shrink-0 text-sm text-slate-400">
          {t('set.number', { n: set.index })}
        </span>
        <Select
          aria-label={t('set.type')}
          value={set.type}
          onChange={(e) => onChange((s) => ({ ...s, type: e.target.value as SetType }))}
          className="flex-1"
        >
          {SetType.options.map((st) => (
            <option key={st} value={st}>
              {t(`set.type.${st}`)}
            </option>
          ))}
        </Select>
        <Button
          variant="ghost"
          aria-label={t('set.remove')}
          disabled={!canRemove}
          onClick={onRemove}
        >
          ✕
        </Button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {!isTime && !isDistance && (
          <Field label={t('set.reps')}>
            {(id) => (
              <RepsInput id={id} value={target.reps} onChange={(reps) => update({ reps })} />
            )}
          </Field>
        )}
        {isDistance && (
          <Field label={t('set.distance')}>
            {(id) => (
              <div className="flex gap-1">
                <NumberInput
                  id={id}
                  decimal
                  value={target.distance?.value ?? null}
                  onValueChange={(v) =>
                    update({
                      distance:
                        v === null ? null : { value: v, unit: target.distance?.unit ?? 'km' },
                    })
                  }
                />
                <Select
                  aria-label={t('set.distance')}
                  className="w-20"
                  value={target.distance?.unit ?? 'km'}
                  onChange={(e) =>
                    update({
                      distance: {
                        value: target.distance?.value ?? 0,
                        unit: e.target.value as DistanceUnit,
                      },
                    })
                  }
                >
                  <option value="km">km</option>
                  <option value="m">m</option>
                  <option value="mi">mi</option>
                </Select>
              </div>
            )}
          </Field>
        )}
        {(isTime || isDistance) && (
          <Field label={t('set.duration')}>
            {(id) => (
              <NumberInput
                id={id}
                value={target.durationSec ?? null}
                onValueChange={(v) =>
                  update({ durationSec: v === null ? null : Math.max(0, Math.round(v)) })
                }
              />
            )}
          </Field>
        )}
        {hasLoad && (
          <Field label={loadLabel}>
            {(id) => (
              <div className="flex gap-1">
                <Select
                  aria-label={t('set.loadMode')}
                  className="w-24 shrink-0"
                  value={mode}
                  onChange={(e) => setLoadMode(e.target.value as LoadMode)}
                >
                  <option value="none">—</option>
                  <option value="kg">kg</option>
                  <option value="lb">lb</option>
                  <option value="pct">%1RM</option>
                </Select>
                {mode !== 'none' && (
                  <NumberInput
                    id={id}
                    decimal
                    value={mode === 'pct' ? target.pct1RM : (target.load?.value ?? null)}
                    onValueChange={(v) => {
                      if (mode === 'pct')
                        update({ pct1RM: v !== null && v > 0 && v <= 200 ? v : null });
                      else
                        update({ load: v === null ? null : { value: Math.max(0, v), unit: mode } });
                    }}
                  />
                )}
              </div>
            )}
          </Field>
        )}
        <Field label={t('set.intensity')}>
          {(id) => (
            <div className="flex gap-1">
              <Select
                aria-label={t('set.intensity')}
                className="w-24 shrink-0"
                value={intensity}
                onChange={(e) => setIntensity(e.target.value as IntensityMode)}
              >
                <option value="none">—</option>
                <option value="rpe">RPE</option>
                <option value="rir">RIR</option>
              </Select>
              {intensity !== 'none' && (
                <NumberInput
                  id={id}
                  decimal={intensity === 'rpe'}
                  value={intensity === 'rpe' ? target.rpe : target.rir}
                  onValueChange={(v) =>
                    intensity === 'rpe'
                      ? update({ rpe: v !== null && v >= 1 && v <= 10 ? v : null })
                      : update({ rir: v !== null && v >= 0 ? Math.round(v) : null })
                  }
                />
              )}
            </div>
          )}
        </Field>
        <Field label={t('set.rest')}>
          {(id) => (
            <NumberInput
              id={id}
              value={target.restSec}
              onValueChange={(v) =>
                update({ restSec: v === null ? null : Math.max(0, Math.round(v)) })
              }
            />
          )}
        </Field>
      </div>
      {preview && (
        <p className={`text-sm ${preview.clamped ? 'text-amber-300' : 'text-sky-200'}`}>
          {preview.text ? t('set.pctResult', { load: preview.text }) : t('set.no1rm')}
          {preview.clamped && `（${t('set.clamped')}）`}
        </p>
      )}
      <TextInput
        aria-label={t('set.note')}
        placeholder={t('set.note')}
        value={target.note}
        onChange={(e) => update({ note: e.target.value })}
      />
    </li>
  );
}
