// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState, type FormEvent } from 'react';
import type { Program } from '../../domain/schema/program';
import type { Session } from '../../domain/schema/session';
import type { Settings } from '../../domain/schema/settings';
import type { Trainee } from '../../domain/schema/trainee';
import type { ExerciseLabels } from '../../export/csv';
import { exportFileName } from '../../export/filename';
import { useI18n } from '../../i18n';
import {
  encrypt,
  exportTrainee,
  fileName,
  MIN_PASSWORD_LENGTH,
  saveFile,
  serialize,
  validatePassword,
} from '../../storage';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, TextInput } from '../../ui/Field';
import { Menu } from '../../ui/Menu';
import { useRepo } from '../app/repo';
import { useLibrary } from '../exercises/library';
import { todayLocal } from '../trainees/draft';

/** Export a trainee's log as CSV, Markdown for AI, a copied AI prompt or a trainee file (§8). */
export function TraineeExport({
  trainee,
  sessions,
  programs,
  settings,
}: {
  trainee: Trainee;
  sessions: readonly Session[];
  programs: readonly Program[];
  settings: Settings;
}) {
  const { t } = useI18n();
  const { byId } = useLibrary();
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [fileOpen, setFileOpen] = useState(false);
  const exercise = (id: string): ExerciseLabels | undefined => {
    const e = byId.get(id);
    return e && { zh: e.name['zh-TW'] ?? null, en: e.name.en ?? null, loadType: e.loadType };
  };
  const options = { formula: settings.e1rmFormula, useRpe: settings.e1rmUseRpe };
  const today = todayLocal();
  const markdown = async () => {
    const { toAiMarkdown } = await import('../../export/markdown-ai');
    return toAiMarkdown({
      t,
      trainee,
      sessions,
      programs,
      exercise,
      options,
      displayUnit: settings.displayUnit,
      exportedAt: new Date().toISOString(),
    });
  };

  async function save(text: string, type: string, name: string) {
    try {
      const outcome = await saveFile(new Blob([text], { type }), name);
      if (outcome !== 'cancelled') setStatus({ ok: true, text: t('export.saved', { name }) });
    } catch {
      setStatus({ ok: false, text: t('export.failed') });
    }
  }

  async function saveCsv() {
    const { sessionsToCsv } = await import('../../export/csv');
    await save(
      sessionsToCsv({ trainee, sessions, programs, exercise, options }),
      'text/csv',
      exportFileName([trainee.nickname, today], '.csv'),
    );
  }

  async function saveMarkdown() {
    await save(
      await markdown(),
      'text/markdown',
      exportFileName([trainee.nickname, today], '.ai.md'),
    );
  }

  async function copyPrompt() {
    try {
      const [{ aiPrompt }, md] = await Promise.all([import('../../export/prompt'), markdown()]);
      await navigator.clipboard.writeText(aiPrompt(t, md));
      setStatus({ ok: true, text: t('export.copied') });
    } catch {
      setStatus({ ok: false, text: t('export.copyFailed') });
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <Menu
          label={t('export.menu')}
          text={t('export.menu')}
          items={[
            { label: t('export.csv'), onSelect: () => void saveCsv() },
            { label: t('export.markdown'), onSelect: () => void saveMarkdown() },
            { label: t('export.copyPrompt'), onSelect: () => void copyPrompt() },
            { label: t('export.traineeFile'), onSelect: () => setFileOpen(true) },
          ]}
        />
      </div>
      {status && (
        <p role="status" className={`text-sm ${status.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
          {status.text}
        </p>
      )}
      {fileOpen && (
        <TraineeFileDialog
          trainee={trainee}
          onOpenChange={setFileOpen}
          onSaved={(name) => setStatus({ ok: true, text: t('export.saved', { name }) })}
        />
      )}
    </div>
  );
}

/** Trainee exchange file (§8.4), optionally encrypted (§6.6). */
function TraineeFileDialog({
  trainee,
  onOpenChange,
  onSaved,
}: {
  trainee: Trainee;
  onOpenChange: (open: boolean) => void;
  onSaved: (name: string) => void;
}) {
  const { t } = useI18n();
  const repo = useRepo();
  const [encrypted, setEncrypted] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    // §6.6: at least 8 characters, typed twice.
    if (encrypted && validatePassword(password)) {
      setError(t('export.passwordTooShort', { n: MIN_PASSWORD_LENGTH }));
      return;
    }
    if (encrypted && password !== confirm) {
      setError(t('export.passwordMismatch'));
      return;
    }
    setBusy(true);
    setError('');
    try {
      const project = await exportTrainee(repo, trainee.id, { appVersion: __APP_VERSION__ });
      const body = encrypted ? await encrypt(serialize(project), password) : project;
      const name = fileName(project);
      const outcome = await saveFile(
        new Blob([serialize(body)], { type: 'application/json' }),
        name,
      );
      if (outcome !== 'cancelled') {
        onSaved(name);
        onOpenChange(false);
      }
    } catch {
      setError(t('export.failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={onOpenChange} title={t('export.traineeFile')}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex min-h-11 items-center gap-2">
          <input
            type="checkbox"
            className="size-5 accent-sky-400"
            checked={encrypted}
            onChange={(e) => setEncrypted(e.target.checked)}
          />
          {t('export.encrypt')}
        </label>
        {encrypted && (
          <>
            <p className="rounded-lg border border-[var(--warn)] bg-[var(--inset)] p-2 text-sm text-[var(--text)]">
              {t('export.passwordWarning')}
            </p>
            <Field label={t('export.password')}>
              {(id) => (
                <TextInput
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                />
              )}
            </Field>
            <Field label={t('export.passwordConfirm')}>
              {(id) => (
                <TextInput
                  id={id}
                  type="password"
                  autoComplete="new-password"
                  value={confirm}
                  onChange={(e) => setConfirm(e.target.value)}
                />
              )}
            </Field>
          </>
        )}
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={() => onOpenChange(false)}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {t('export.go')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
