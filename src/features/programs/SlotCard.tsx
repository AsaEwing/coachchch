// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { exerciseName } from '../../domain/library';
import { newSet, renumberSets } from '../../domain/program-ops';
import type { EquipmentProfile } from '../../domain/schema/equipment';
import type { PlannedSet, Slot } from '../../domain/schema/program';
import { useI18n } from '../../i18n';
import { equipmentProfileName } from '../../i18n/equipment';
import { Button } from '../../ui/Button';
import { Field, Select, TextInput } from '../../ui/Field';
import { Menu, type MenuItem } from '../../ui/Menu';
import type { PickerExercise } from '../exercises/library';
import { SetRow, type PctPreview } from './SetRow';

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
  const loadType = exercise?.loadType ?? 'load';
  const usesEquipment = loadType === 'load' || loadType === 'bw_plus' || loadType === 'assisted';
  const name = exercise ? exerciseName(exercise, locale) : slot.exerciseId;
  const setSets = (fn: (sets: PlannedSet[]) => PlannedSet[]) =>
    onChange((s) => ({ ...s, sets: renumberSets(fn(s.sets)) }));

  function addSet() {
    setSets((sets) => {
      const last = sets.at(-1);
      const next = last
        ? { ...last, id: newSet(0).id, target: structuredClone(last.target) }
        : newSet(sets.length + 1);
      return [...sets, next];
    });
  }

  return (
    <li
      className={`flex flex-col gap-3 rounded-xl bg-slate-800/60 p-3 ${slot.supersetGroup ? 'border-l-4 border-sky-500' : ''} ${inSupersetWithNext ? 'rounded-b-none' : ''}`}
    >
      <div className="flex items-center gap-2">
        <span className="rounded bg-sky-500/20 px-2 py-0.5 text-sm font-semibold text-sky-200">
          {label}
        </span>
        <h4 className="min-w-0 flex-1 truncate font-medium">{name}</h4>
        <Menu label={`${t('common.more')}：${name}`} items={menu} />
      </div>
      {usesEquipment && (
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
      )}
      <ol className="flex flex-col gap-2">
        {slot.sets.map((s) => (
          <SetRow
            key={s.id}
            set={s}
            loadType={loadType}
            pctPreview={pctPreview}
            canRemove={slot.sets.length > 1}
            onChange={(fn) => setSets((sets) => sets.map((x) => (x.id === s.id ? fn(x) : x)))}
            onRemove={() => setSets((sets) => sets.filter((x) => x.id !== s.id))}
          />
        ))}
      </ol>
      <Button onClick={addSet}>＋ {t('set.add')}</Button>
      <TextInput
        aria-label={t('slot.note')}
        placeholder={t('slot.note')}
        value={slot.note}
        onChange={(e) => onChange((x) => ({ ...x, note: e.target.value }))}
      />
    </li>
  );
}
