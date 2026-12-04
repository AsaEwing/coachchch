// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { uuidv7 } from '../../domain/ids';
import type { Trainee } from '../../domain/schema/trainee';
import { latestBodyweight, upsertBodyweight } from '../../domain/trainee-ops';
import type { WeightUnit } from '../../domain/units';
import { useI18n } from '../../i18n';
import type { Draft } from '../../storage';
import { Button } from '../../ui/Button';
import { Field, NumberInput, Select, TextArea, TextInput } from '../../ui/Field';
import { useRepo, useStoredSettings } from '../app/repo';
import { newTraineeDraft, todayLocal } from './draft';

/** Create or edit a trainee (§5.1 ST-1, ST-2). */
export function TraineeForm({ traineeId }: { traineeId?: string }) {
  const { t } = useI18n();
  const repo = useRepo();
  const existing = useLiveQuery(
    async () => (traineeId ? ((await repo.get('trainees', traineeId)) ?? null) : null),
    [repo, traineeId],
  );
  if (existing === undefined) return <p className="p-4 text-slate-400">{t('common.loading')}</p>;
  if (traineeId && !existing) return <p className="p-4 text-slate-400">{t('trainee.notFound')}</p>;
  return <TraineeFormInner key={traineeId ?? 'new'} existing={existing} />;
}

function TraineeFormInner({ existing }: { existing: Trainee | null }) {
  const { t } = useI18n();
  const repo = useRepo();
  const settings = useStoredSettings();
  const [, navigate] = useLocation();
  const [draft, setDraft] = useState<Draft<Trainee>>(() => existing ?? newTraineeDraft(uuidv7()));
  const latest = latestBodyweight(draft);
  const [rawWeight, setWeight] = useState<number | null>(latest?.weight.value ?? null);
  const [unit, setUnit] = useState<WeightUnit>(
    latest?.weight.unit ?? settings?.displayUnit ?? 'kg',
  );
  const [busy, setBusy] = useState(false);

  const set = <K extends keyof Draft<Trainee>>(key: K, value: Draft<Trainee>[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!draft.nickname.trim() || busy) return;
    setBusy(true);
    const year = draft.birthYear;
    const height = draft.heightCm;
    let next: Draft<Trainee> = {
      ...draft,
      nickname: draft.nickname.trim(),
      birthYear:
        year != null && Number.isInteger(year) && year >= 1900 && year <= 2100 ? year : null,
      heightCm: height != null && height > 0 ? height : null,
    };
    const weight = rawWeight !== null && rawWeight > 0 ? rawWeight : null;
    const changed =
      weight !== (latest?.weight.value ?? null) ||
      (weight !== null && unit !== latest?.weight.unit);
    if (changed)
      next = upsertBodyweight(next, todayLocal(), weight === null ? null : { value: weight, unit });
    const saved = await repo.save('trainees', next);
    navigate(`/trainees/${saved.id}`);
  }

  return (
    <form onSubmit={submit} className="mx-auto flex w-full max-w-xl flex-col gap-4 p-4">
      <h2 className="text-xl font-semibold">{existing ? t('trainee.edit') : t('trainee.add')}</h2>
      <Field label={t('trainee.nickname')}>
        {(id) => (
          <TextInput
            id={id}
            required
            value={draft.nickname}
            onChange={(e) => set('nickname', e.target.value)}
          />
        )}
      </Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label={t('trainee.sex')}>
          {(id) => (
            <Select
              id={id}
              value={draft.sex ?? ''}
              onChange={(e) => set('sex', (e.target.value || null) as Trainee['sex'])}
            >
              <option value="">—</option>
              <option value="M">{t('trainee.sex.M')}</option>
              <option value="F">{t('trainee.sex.F')}</option>
              <option value="X">{t('trainee.sex.X')}</option>
            </Select>
          )}
        </Field>
        <Field label={t('trainee.birthYear')}>
          {(id) => (
            <NumberInput
              id={id}
              value={draft.birthYear ?? null}
              onValueChange={(v) => set('birthYear', v)}
            />
          )}
        </Field>
        <Field label={t('trainee.heightCm')}>
          {(id) => (
            <NumberInput
              id={id}
              decimal
              value={draft.heightCm ?? null}
              onValueChange={(v) => set('heightCm', v)}
            />
          )}
        </Field>
        <Field label={t('trainee.bodyweight')} hint={t('trainee.bodyweightHint')}>
          {(id) => (
            <div className="flex gap-2">
              <NumberInput id={id} decimal value={rawWeight} onValueChange={setWeight} />
              <Select
                aria-label={t('trainee.bodyweight')}
                className="w-20"
                value={unit}
                onChange={(e) => setUnit(e.target.value as WeightUnit)}
              >
                <option value="kg">kg</option>
                <option value="lb">lb</option>
              </Select>
            </div>
          )}
        </Field>
      </div>
      <Field label={t('trainee.notes')}>
        {(id) => (
          <TextArea id={id} value={draft.notes} onChange={(e) => set('notes', e.target.value)} />
        )}
      </Field>
      <div className="flex justify-end gap-2">
        <Button onClick={() => history.back()}>{t('common.cancel')}</Button>
        <Button type="submit" variant="primary" disabled={busy || !draft.nickname.trim()}>
          {t('common.save')}
        </Button>
      </div>
    </form>
  );
}
