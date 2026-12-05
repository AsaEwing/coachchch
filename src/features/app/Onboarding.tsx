// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useEffect, useState, type FormEvent } from 'react';
import { useLocation } from 'wouter';
import { uuidv7 } from '../../domain/ids';
import { DEFAULT_SETTINGS, type AppMode } from '../../domain/schema/settings';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { Field, TextInput } from '../../ui/Field';
import { useRepo } from './repo';
import { newTraineeDraft } from '../trainees/draft';

/** First launch: choose coach or solo mode (§4.1). Solo mode creates the "self" trainee. */
export function Onboarding() {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const [location, navigate] = useLocation();
  const [mode, setMode] = useState<AppMode>('coach');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const trimmed = name.trim();
  const canSubmit = !busy && (mode === 'coach' || trimmed !== '');

  // If site data was cleared while a browser tab stayed on a stale route (e.g. /trainees/<old-id>),
  // reset the URL to / so completing onboarding never lands on a deleted UUID.
  useEffect(() => {
    if (location !== '/') {
      navigate('/', { replace: true });
    }
  }, [location, navigate]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!canSubmit) return;
    setBusy(true);
    let targetPath = '/';
    if (mode === 'solo') {
      const existing = await repo.list('trainees');
      const current = existing.find((x) => !x.archived) ?? existing[0];
      const self = current
        ? current.nickname === trimmed
          ? current
          : await repo.save('trainees', { ...current, nickname: trimmed })
        : await repo.save('trainees', { ...newTraineeDraft(uuidv7()), nickname: trimmed });
      targetPath = `/trainees/${self.id}`;
    }
    await repo.saveSettings({
      ...DEFAULT_SETTINGS,
      locale,
      mode,
      ...(trimmed ? { ownerName: trimmed } : {}),
    });
    navigate(targetPath, { replace: true });
  }

  const options: { value: AppMode; title: string; hint: string }[] = [
    { value: 'coach', title: t('onboarding.coach'), hint: t('onboarding.coachHint') },
    { value: 'solo', title: t('onboarding.solo'), hint: t('onboarding.soloHint') },
  ];

  return (
    <main className="mx-auto flex w-full max-w-lg flex-1 flex-col justify-center gap-6 px-4 py-8">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight">{t('onboarding.title')}</h1>
        <p className="text-slate-300">{t('onboarding.intro')}</p>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-5">
        <fieldset className="flex flex-col gap-3">
          <legend className="mb-2 text-sm text-slate-300">{t('onboarding.mode')}</legend>
          {options.map((o) => (
            <label
              key={o.value}
              className={`flex min-h-11 cursor-pointer gap-3 rounded-xl border p-4 ${mode === o.value ? 'border-sky-400 bg-slate-800' : 'border-slate-700'}`}
            >
              <input
                type="radio"
                name="mode"
                value={o.value}
                checked={mode === o.value}
                onChange={() => setMode(o.value)}
                className="mt-1 size-5 accent-sky-400"
              />
              <span className="flex flex-col gap-1 font-semibold">
                {o.title}
                <small className="text-sm font-normal text-slate-400">{o.hint}</small>
              </span>
            </label>
          ))}
        </fieldset>
        <Field label={mode === 'solo' ? t('onboarding.nameSolo') : t('onboarding.nameCoach')}>
          {(id) => (
            <TextInput
              id={id}
              value={name}
              required={mode === 'solo'}
              autoComplete="nickname"
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" variant="primary" disabled={!canSubmit}>
          {t('onboarding.start')}
        </Button>
      </form>
    </main>
  );
}
