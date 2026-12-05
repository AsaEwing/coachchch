// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { Redirect, useLocation } from 'wouter';
import { uuidv7 } from '../../domain/ids';
import type { Settings } from '../../domain/schema/settings';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { Field, TextInput } from '../../ui/Field';
import { useRepo } from '../app/repo';
import { newTraineeDraft } from './draft';

/**
 * Self-repair fallback for solo mode when the target trainee cannot be found:
 * - If another live trainee exists in IndexedDB, redirects seamlessly to it.
 * - Otherwise presents a focused form to recreate the user's own profile instead of a dead-end error.
 */
export function SoloSelfRepair({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const repo = useRepo();
  const [, navigate] = useLocation();
  const trainees = useLiveQuery(() => repo.list('trainees'), [repo]);
  const [name, setName] = useState(() => settings.ownerName ?? '');
  const [busy, setBusy] = useState(false);

  if (trainees === undefined) {
    return <p className="p-4 text-[var(--muted)]">{t('common.loading')}</p>;
  }

  const existing = trainees.find((x) => !x.archived) ?? trainees[0];
  if (existing) {
    return <Redirect to={`/trainees/${existing.id}`} replace />;
  }

  const trimmed = name.trim();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!trimmed || busy) return;
    setBusy(true);
    const created = await repo.save('trainees', {
      ...newTraineeDraft(uuidv7()),
      nickname: trimmed,
    });
    if (settings.ownerName !== trimmed) {
      await repo.updateSettings({ ownerName: trimmed });
    }
    navigate(`/trainees/${created.id}`, { replace: true });
  }

  return (
    <section className="mx-auto flex w-full max-w-lg flex-col gap-4 p-4">
      <div className="flex flex-col gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-5">
        <h2 className="text-xl font-semibold">{t('trainee.soloRepairTitle')}</h2>
        <p className="text-sm text-[var(--text2)]">{t('trainee.soloRepairBody')}</p>
        <form onSubmit={(e) => void submit(e)} className="mt-2 flex flex-col gap-4">
          <Field label={t('onboarding.nameSolo')}>
            {(id) => (
              <TextInput
                id={id}
                required
                autoComplete="nickname"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            )}
          </Field>
          <Button type="submit" variant="primary" disabled={busy || !trimmed}>
            {t('trainee.soloRepairAction')}
          </Button>
        </form>
      </div>
    </section>
  );
}
