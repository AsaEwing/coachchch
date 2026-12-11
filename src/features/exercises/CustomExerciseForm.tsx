// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState, type FormEvent } from 'react';
import { uuidv7 } from '../../domain/ids';
import { CUSTOM_PREFIX } from '../../domain/schema/common';
import { LoadType, type Exercise } from '../../domain/schema/exercise';
import { Equipment, Muscle } from '../../domain/schema/library';
import { useI18n } from '../../i18n';
import { equipmentProfileName } from '../../i18n/equipment';
import { equipmentKey, muscleKey } from '../../i18n/vocabulary';
import type { Draft } from '../../storage';
import { Button } from '../../ui/Button';
import { Field, Select, TextInput } from '../../ui/Field';
import { useEquipmentProfiles, useRepo } from '../app/repo';
import { customToPicker, type PickerExercise } from './library';

function Chips<T extends string>({
  legend,
  options,
  selected,
  label,
  onChange,
}: {
  legend: string;
  options: readonly T[];
  selected: readonly T[];
  label: (value: T) => string;
  onChange: (next: T[]) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-2">
      <legend className="mb-1 text-sm text-slate-300">{legend}</legend>
      <div className="flex flex-wrap gap-1">
        {options.map((o) => {
          const on = selected.includes(o);
          return (
            <label
              key={o}
              className={`inline-flex min-h-11 cursor-pointer items-center rounded-full border px-3 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-sky-400 ${on ? 'border-sky-400 bg-sky-500/20' : 'border-slate-600'}`}
            >
              <input
                type="checkbox"
                className="sr-only"
                checked={on}
                onChange={() => onChange(on ? selected.filter((x) => x !== o) : [...selected, o])}
              />
              {label(o)}
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

/** Create or edit a coach-defined exercise with a `custom:<uuidv7>` id (§5.2 EX-3). */
export function CustomExerciseForm({
  initialName = '',
  existing,
  onCancel,
  onCreated,
}: {
  initialName?: string;
  existing?: Exercise;
  onCancel: () => void;
  onCreated: (exercise: PickerExercise) => void;
}) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const profiles = useEquipmentProfiles();
  const [zh, setZh] = useState(
    existing ? (existing.name['zh-TW'] ?? '') : locale === 'zh-TW' ? initialName : '',
  );
  const [en, setEn] = useState(
    existing ? (existing.name.en ?? '') : locale === 'en' ? initialName : '',
  );
  const [primary, setPrimary] = useState<Muscle[]>(
    existing ? (existing.primaryMuscles as Muscle[]) : [],
  );
  const [secondary, setSecondary] = useState<Muscle[]>(
    existing ? (existing.secondaryMuscles as Muscle[]) : [],
  );
  const [equipment, setEquipment] = useState<Equipment[]>(
    existing ? (existing.equipment as Equipment[]) : [],
  );
  const [mechanic, setMechanic] = useState<Exercise['mechanic']>(existing?.mechanic ?? null);
  const [loadType, setLoadType] = useState<LoadType>(existing?.loadType ?? 'load');
  const [unilateral, setUnilateral] = useState(existing?.unilateral ?? false);
  const [profileId, setProfileId] = useState(existing?.defaultEquipmentProfileId ?? '');
  const hasName = zh.trim() !== '' || en.trim() !== '';

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!hasName) return;
    const draft: Draft<Exercise> = {
      id: existing?.id ?? `${CUSTOM_PREFIX}${uuidv7()}`,
      name: {
        ...(zh.trim() ? { 'zh-TW': zh.trim() } : {}),
        ...(en.trim() ? { en: en.trim() } : {}),
      },
      primaryMuscles: primary,
      secondaryMuscles: secondary,
      equipment,
      mechanic,
      loadType,
      defaultEquipmentProfileId: profileId || null,
      unilateral,
      reportedAt: existing?.reportedAt ?? null,
    };
    const saved = await repo.save('customExercises', draft);
    onCreated(customToPicker(saved));
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label={t('custom.nameZh')}>
          {(id) => <TextInput id={id} value={zh} onChange={(e) => setZh(e.target.value)} />}
        </Field>
        <Field label={t('custom.nameEn')}>
          {(id) => <TextInput id={id} value={en} onChange={(e) => setEn(e.target.value)} />}
        </Field>
      </div>
      {!hasName && <p className="text-xs text-slate-400">{t('custom.nameRequired')}</p>}
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('custom.loadType')}>
          {(id) => (
            <Select
              id={id}
              value={loadType}
              onChange={(e) => setLoadType(e.target.value as LoadType)}
            >
              {LoadType.options.map((l) => (
                <option key={l} value={l}>
                  {t(`loadType.${l}`)}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label={t('custom.mechanic')}>
          {(id) => (
            <Select
              id={id}
              value={mechanic ?? ''}
              onChange={(e) => setMechanic((e.target.value || null) as Exercise['mechanic'])}
            >
              <option value="">—</option>
              <option value="compound">{t('custom.mechanic.compound')}</option>
              <option value="isolation">{t('custom.mechanic.isolation')}</option>
            </Select>
          )}
        </Field>
      </div>
      <Field label={t('custom.profile')}>
        {(id) => (
          <Select id={id} value={profileId} onChange={(e) => setProfileId(e.target.value)}>
            <option value="">{t('common.none')}</option>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {equipmentProfileName(p, t)}
              </option>
            ))}
          </Select>
        )}
      </Field>
      <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={unilateral}
          onChange={(e) => setUnilateral(e.target.checked)}
          className="size-5 accent-sky-400"
        />
        {t('custom.unilateral')}
      </label>
      <Chips
        legend={t('custom.primaryMuscles')}
        options={Muscle.options}
        selected={primary}
        label={(m) => t(muscleKey(m))}
        onChange={setPrimary}
      />
      <Chips
        legend={t('custom.secondaryMuscles')}
        options={Muscle.options}
        selected={secondary}
        label={(m) => t(muscleKey(m))}
        onChange={setSecondary}
      />
      <Chips
        legend={t('custom.equipment')}
        options={Equipment.options}
        selected={equipment}
        label={(x) => t(equipmentKey(x))}
        onChange={setEquipment}
      />
      <div className="flex justify-end gap-2">
        <Button onClick={onCancel}>{t('common.back')}</Button>
        <Button type="submit" variant="primary" disabled={!hasName}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}
