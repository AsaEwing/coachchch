// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import { exerciseName } from '../../domain/library';
import {
  applySlotIntensity,
  applySlotLoadMode,
  applySlotRest,
  newSet,
  renumberSets,
  type SlotIntensityMode,
  type SlotLoadMode,
} from '../../domain/program-ops';
import type { EquipmentProfile } from '../../domain/schema/equipment';
import type { PlannedSet, Slot } from '../../domain/schema/program';
import { useI18n } from '../../i18n';
import { equipmentProfileName } from '../../i18n/equipment';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, Select, TextInput } from '../../ui/Field';
import { IntensityHelp } from '../../ui/IntensityHelp';
import { parseNumber } from '../../ui/input';
import { Menu, type MenuItem } from '../../ui/Menu';
import type { PickerExercise } from '../exercises/library';
import { SetRow, type PctPreview } from './SetRow';

function deriveIntensityMode(sets: readonly PlannedSet[]): SlotIntensityMode {
  for (const s of sets) {
    if (s.type === 'warmup') continue;
    if (s.target.rpe !== null) return 'rpe';
    if (s.target.rir !== null) return 'rir';
  }
  return 'none';
}

function deriveLoadMode(sets: readonly PlannedSet[]): SlotLoadMode {
  for (const s of sets) {
    if (s.target.pct1RM !== null) return 'pct';
    if (s.target.load !== null) return s.target.load.unit;
  }
  return 'none';
}

function deriveSlotRestSec(sets: readonly PlannedSet[]): number | null {
  const counts = new Map<number, number>();
  const working = sets.filter((s) => s.type !== 'warmup');
  const pool = working.length > 0 ? working : sets;
  for (const s of pool) {
    if (s.target.restSec !== null) {
      counts.set(s.target.restSec, (counts.get(s.target.restSec) ?? 0) + 1);
    }
  }
  let best: number | null = null;
  let bestCount = 0;
  for (const [sec, count] of counts) {
    if (count > bestCount) {
      best = sec;
      bestCount = count;
    }
  }
  return best;
}

const slotSelectClass =
  'h-10 w-full min-w-0 rounded-lg border border-slate-600 bg-slate-900 px-2 text-sm text-slate-100 focus:border-sky-400 focus:outline-none';

function SlotRestInput({
  value,
  ariaLabel,
  onChange,
}: {
  value: number | null;
  ariaLabel: string;
  onChange: (sec: number | null) => void;
}) {
  const [text, setText] = useState(value === null ? '' : String(value));
  if (parseNumber(text) !== value && !(text.trim() !== '' && parseNumber(text) === undefined)) {
    setText(value === null ? '' : String(value));
  }
  return (
    <input
      type="text"
      inputMode="numeric"
      aria-label={ariaLabel}
      placeholder="90"
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        const n = parseNumber(e.target.value);
        if (n !== undefined && n !== value) {
          onChange(n === null ? null : Math.max(0, Math.round(n)));
        }
      }}
      onBlur={() => {
        if (parseNumber(text) === undefined) setText(value === null ? '' : String(value));
      }}
      className="h-10 w-full min-w-0 rounded-lg border border-slate-600 bg-slate-900 px-2 text-center text-sm text-slate-100 tabular-nums placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
    />
  );
}

export function SlotCard({
  slot,
  label,
  exercise,
  profiles,
  inSupersetWithNext,
  menu,
  pctPreview,
  onChange,
}: {
  slot: Slot;
  label: string;
  exercise: PickerExercise | undefined;
  profiles: readonly EquipmentProfile[];
  inSupersetWithNext: boolean;
  menu: MenuItem[];
  pctPreview: (pct: number) => PctPreview;
  onChange: (fn: (slot: Slot) => Slot) => void;
}) {
  const { t, locale } = useI18n();
  const [helpOpen, setHelpOpen] = useState(false);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [preferredLoadMode, setPreferredLoadMode] = useState<SlotLoadMode | null>(null);
  const [preferredIntensityMode, setPreferredIntensityMode] = useState<SlotIntensityMode | null>(
    null,
  );

  const loadType = exercise?.loadType ?? 'load';
  const usesEquipment = loadType === 'load' || loadType === 'bw_plus' || loadType === 'assisted';
  const name = exercise ? exerciseName(exercise, locale) : slot.exerciseId;

  const derivedIntensity = deriveIntensityMode(slot.sets);
  const derivedLoad = deriveLoadMode(slot.sets);
  const intensityMode: SlotIntensityMode =
    derivedIntensity !== 'none' ? derivedIntensity : (preferredIntensityMode ?? 'none');
  const loadMode: SlotLoadMode =
    derivedLoad !== 'none' ? derivedLoad : (preferredLoadMode ?? 'none');
  const slotRestSec = deriveSlotRestSec(slot.sets);

  const setSets = (fn: (sets: PlannedSet[]) => PlannedSet[]) =>
    onChange((s) => ({ ...s, sets: renumberSets(fn(s.sets)) }));

  const activeProfileId = slot.equipmentProfileId ?? exercise?.defaultEquipmentProfileId ?? null;
  const activeProfile = activeProfileId ? profiles.find((p) => p.id === activeProfileId) : null;
  const equipmentLabel = activeProfile
    ? equipmentProfileName(activeProfile, t)
    : usesEquipment
      ? t('slot.equipmentDefault')
      : t(`loadType.${loadType}`);

  const loadLabel =
    loadType === 'bw_plus'
      ? t('set.added')
      : loadType === 'assisted'
        ? t('set.assist')
        : t('set.load');

  const weightColHeader =
    loadType === 'distance'
      ? t('set.distance')
      : loadMode === 'pct'
        ? '%1RM'
        : loadMode === 'kg' || loadMode === 'lb'
          ? `${loadLabel} (${loadMode})`
          : loadLabel;

  const gridCols =
    intensityMode !== 'none'
      ? 'grid-cols-[36px_minmax(0,1fr)_minmax(0,1fr)_56px_36px]'
      : 'grid-cols-[36px_minmax(0,1fr)_minmax(0,1fr)_36px]';

  function handleIntensityChange(next: SlotIntensityMode) {
    setPreferredIntensityMode(next);
    onChange((s) => applySlotIntensity(s, next));
  }

  function handleLoadModeChange(next: SlotLoadMode) {
    setPreferredLoadMode(next);
    onChange((s) => applySlotLoadMode(s, next));
  }

  function handleRestChange(sec: number | null) {
    onChange((s) => applySlotRest(s, sec));
  }

  function addSet() {
    setSets((sets) => {
      const last = sets.at(-1);
      const next = last
        ? { ...last, id: newSet(0).id, target: structuredClone(last.target) }
        : newSet(sets.length + 1);
      return [...sets, next];
    });
  }

  const slotMenu: MenuItem[] = usesEquipment
    ? [{ label: t('slot.equipment'), onSelect: () => setEquipmentOpen(true) }, ...menu]
    : menu;

  const workingNumbers: number[] = [];
  let workingSeq = 0;
  for (const s of slot.sets) {
    if (s.type !== 'warmup') workingSeq += 1;
    workingNumbers.push(workingSeq);
  }

  return (
    <li
      className={`flex flex-col gap-2.5 rounded-xl bg-[var(--surface)] p-3 ${slot.supersetGroup ? 'border-l-4 border-[var(--accent)]' : ''} ${inSupersetWithNext ? 'rounded-b-none' : ''}`}
    >
      <div className="flex items-center gap-2">
        <span className="shrink-0 rounded bg-[var(--accent)] px-2 py-0.5 text-sm font-semibold text-[var(--on)]">
          {label}
        </span>
        <h4 className="min-w-0 flex-1 truncate font-medium text-[var(--text)]">{name}</h4>
        <Menu label={`${t('common.more')}：${name}`} items={slotMenu} />
      </div>

      <div className={`grid gap-1.5 ${usesEquipment ? 'grid-cols-3' : 'grid-cols-2'}`}>
        <label className="flex min-w-0 flex-col gap-0.5 text-[11px] text-slate-400">
          <span className="truncate">{t('set.intensity')}</span>
          <select
            aria-label={t('set.intensity')}
            value={intensityMode}
            onChange={(e) => handleIntensityChange(e.target.value as SlotIntensityMode)}
            className={slotSelectClass}
          >
            <option value="rir">RIR</option>
            <option value="rpe">RPE</option>
            <option value="none">{t('slot.intensityNone')}</option>
          </select>
        </label>

        {usesEquipment && (
          <label className="flex min-w-0 flex-col gap-0.5 text-[11px] text-slate-400">
            <span className="truncate">{t('set.loadMode')}</span>
            <select
              aria-label={t('set.loadMode')}
              value={loadMode}
              onChange={(e) => handleLoadModeChange(e.target.value as SlotLoadMode)}
              className={slotSelectClass}
            >
              <option value="kg">kg</option>
              <option value="lb">lb</option>
              <option value="pct">%1RM</option>
              <option value="none">{t('set.loadMode.none')}</option>
            </select>
          </label>
        )}

        <label className="flex min-w-0 flex-col gap-0.5 text-[11px] text-slate-400">
          <span className="truncate">{t('slot.restSec')}</span>
          <SlotRestInput
            ariaLabel={t('slot.restSec')}
            value={slotRestSec}
            onChange={handleRestChange}
          />
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs">
        <span className="min-w-0 text-slate-400">
          {t('slot.defaultsHint', { equipment: equipmentLabel })}
        </span>
        <button
          type="button"
          data-touch-exception="intensity-help"
          aria-expanded={helpOpen}
          onClick={() => setHelpOpen((o) => !o)}
          className="inline-flex h-9 shrink-0 items-center rounded-md px-1.5 text-xs font-medium text-sky-200 hover:bg-slate-700/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
        >
          {t('intensity.helpTitle')}
        </button>
      </div>

      {helpOpen && <IntensityHelp showBeginnerTip />}

      <div
        className={`grid ${gridCols} items-center gap-1.5 text-center text-xs font-medium text-slate-400`}
      >
        <span>{t('set.colSet')}</span>
        <span>
          {loadType === 'time' || loadType === 'distance' ? t('set.duration') : t('set.colReps')}
        </span>
        <span className="truncate">{weightColHeader}</span>
        {intensityMode !== 'none' && <span>{intensityMode === 'rir' ? 'RIR' : 'RPE'}</span>}
        <span className="sr-only">{t('set.remove')}</span>
      </div>

      <ol className="flex flex-col gap-1.5">
        {slot.sets.map((s, idx) => (
          <SetRow
            key={s.id}
            set={s}
            displayNumber={workingNumbers[idx] ?? idx + 1}
            loadType={loadType}
            loadMode={loadMode}
            intensityMode={intensityMode}
            slotRestSec={slotRestSec}
            pctPreview={pctPreview}
            canRemove={slot.sets.length > 1}
            onChange={(fn) => setSets((sets) => sets.map((x) => (x.id === s.id ? fn(x) : x)))}
            onRemove={() => setSets((sets) => sets.filter((x) => x.id !== s.id))}
          />
        ))}
      </ol>

      <Button onClick={addSet} className="w-full">
        ＋ {t('set.addCopy')}
      </Button>

      <TextInput
        aria-label={t('slot.note')}
        placeholder={t('slot.note')}
        value={slot.note}
        onChange={(e) => onChange((x) => ({ ...x, note: e.target.value }))}
        className="min-w-0 text-sm"
      />

      {usesEquipment && (
        <Dialog open={equipmentOpen} onOpenChange={setEquipmentOpen} title={t('slot.equipment')}>
          <Field label={t('slot.equipment')}>
            {(id) => (
              <Select
                id={id}
                value={slot.equipmentProfileId ?? ''}
                onChange={(e) =>
                  onChange((x) => ({ ...x, equipmentProfileId: e.target.value || null }))
                }
              >
                <option value="">
                  {t('slot.equipmentDefault')}
                  {exercise?.defaultEquipmentProfileId
                    ? `（${equipmentProfileName(
                        profiles.find((p) => p.id === exercise.defaultEquipmentProfileId) ?? {
                          id: exercise.defaultEquipmentProfileId,
                          name: exercise.defaultEquipmentProfileId,
                        },
                        t,
                      )}）`
                    : ''}
                </option>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>
                    {equipmentProfileName(p, t)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setEquipmentOpen(false)}>
              {t('common.close')}
            </Button>
          </div>
        </Dialog>
      )}
    </li>
  );
}
