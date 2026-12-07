// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'wouter';
import type { ProjectFile } from '../../domain/schema/project';
import type { Settings } from '../../domain/schema/settings';
import { formatDateTime, useI18n } from '../../i18n';
import {
  encrypt,
  exportProject,
  fileName,
  getBackupState,
  markExported,
  mergeInto,
  MIN_PASSWORD_LENGTH,
  readProjectFile,
  replaceAll,
  saveFile,
  serialize,
  validatePassword,
} from '../../storage';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { Field, NumberInput, TextInput } from '../../ui/Field';
import { downloadBackup } from '../app/backup';
import { useRepo } from '../app/repo';

/** Backup reminder settings (SE-3) + full project export/import (§6.4–§6.6). */
export function BackupSection({
  settings,
  onSave,
}: {
  settings: Settings;
  onSave: (patch: Partial<Settings>) => Promise<void>;
}) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const backupState = useLiveQuery(() => getBackupState(repo.db), [repo]);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [pendingRaw, setPendingRaw] = useState<string | null>(null);
  const [pendingProject, setPendingProject] = useState<ProjectFile | null>(null);

  const reminderEnabled = settings.backupReminderDays !== null;

  const formattedLastExport = backupState?.lastExportAt
    ? formatDateTime(backupState.lastExportAt, locale)
    : t('settings.backup.never');

  async function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setStatus(null);
    const text = await file.text();
    const res = await readProjectFile(text);
    if (res.ok) {
      setPendingProject(res.project);
      return;
    }
    if (res.error === 'password_required') {
      setPendingRaw(text);
      return;
    }
    setStatus({ ok: false, text: errorMessage(res.error, res.issues[0]?.path) });
  }

  function errorMessage(code: string, issuePath?: string): string {
    if (code === 'newer_version') return t('settings.import.newerVersion');
    if (code === 'unknown_format' || code === 'invalid_json') {
      return t('settings.import.invalidFormat');
    }
    if (code === 'wrong_password') return t('settings.import.wrongPassword');
    return issuePath
      ? t('settings.import.invalidAt', { path: issuePath })
      : t('settings.import.invalidFormat');
  }

  return (
    <section
      aria-labelledby="settings-backup-heading"
      className="flex flex-col gap-4 rounded-xl border border-slate-800 bg-slate-800/40 p-4"
    >
      <h3 id="settings-backup-heading" className="text-base font-semibold">
        {t('settings.backup.title')}
      </h3>

      <div className="flex flex-col gap-2 text-sm text-slate-300">
        <p>
          {t('settings.backup.lastExport')}：{formattedLastExport}
        </p>
        <p>{t('settings.backup.pendingChanges', { count: backupState?.changedCount ?? 0 })}</p>
      </div>

      <div className="flex flex-col gap-2">
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input
            type="checkbox"
            className="size-5 accent-sky-400"
            checked={reminderEnabled}
            onChange={(e) => void onSave({ backupReminderDays: e.target.checked ? 7 : null })}
          />
          {t('settings.backup.enableReminder')}
        </label>
        {reminderEnabled && (
          <Field label={t('settings.backup.reminderDays')} hint={t('settings.backup.reminderHint')}>
            {(id) => (
              <NumberInput
                id={id}
                value={settings.backupReminderDays}
                onValueChange={(v) => {
                  if (v === null) return;
                  const clamped = Math.min(30, Math.max(1, Math.round(v)));
                  void onSave({ backupReminderDays: clamped });
                }}
              />
            )}
          </Field>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="primary" onClick={() => setExportOpen(true)}>
          {t('settings.backup.exportProject')}
        </Button>
        <Button onClick={() => fileInputRef.current?.click()}>
          {t('settings.backup.importFile')}
        </Button>
        <Link
          href="/settings/import-text"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] transition-colors hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
        >
          {t('settings.backup.importText')}
        </Link>
        <Link
          href="/settings/exercise-report"
          className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 text-sm text-[var(--text)] transition-colors hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
        >
          {t('settings.backup.exerciseReport')}
        </Link>
        <input
          ref={fileInputRef}
          type="file"
          accept=".coachchch,.json,application/json"
          className="sr-only"
          aria-label={t('settings.backup.importFile')}
          onChange={(e) => void handleFileChange(e)}
        />
      </div>

      {status && (
        <p role="status" className={`text-sm ${status.ok ? 'text-emerald-300' : 'text-rose-300'}`}>
          {status.text}
        </p>
      )}

      {exportOpen && (
        <ProjectExportDialog
          onClose={() => setExportOpen(false)}
          onSaved={(name) => setStatus({ ok: true, text: t('export.saved', { name }) })}
        />
      )}

      {pendingRaw !== null && (
        <DecryptDialog
          rawText={pendingRaw}
          onClose={() => setPendingRaw(null)}
          onDecrypted={(project) => {
            setPendingRaw(null);
            setPendingProject(project);
          }}
        />
      )}

      {pendingProject !== null && (
        <ImportConfirmDialog
          project={pendingProject}
          onClose={() => setPendingProject(null)}
          onDone={(text) => {
            setPendingProject(null);
            setStatus({ ok: true, text });
          }}
          onError={(text) => {
            setPendingProject(null);
            setStatus({ ok: false, text });
          }}
        />
      )}
    </section>
  );
}

function ProjectExportDialog({
  onClose,
  onSaved,
}: {
  onClose: () => void;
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
      const now = new Date();
      const project = await exportProject(repo, { appVersion: __APP_VERSION__ }, now);
      const body = encrypted ? await encrypt(serialize(project), password) : project;
      const name = fileName(project);
      const outcome = await saveFile(
        new Blob([serialize(body)], { type: 'application/json' }),
        name,
      );
      if (outcome !== 'cancelled') {
        await markExported(repo.db, now);
        onSaved(name);
        onClose();
      }
    } catch {
      setError(t('export.failed'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('settings.backup.exportProject')}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <label className="flex min-h-11 cursor-pointer items-center gap-2">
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
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" disabled={busy}>
            {t('export.go')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function DecryptDialog({
  rawText,
  onClose,
  onDecrypted,
}: {
  rawText: string;
  onClose: () => void;
  onDecrypted: (project: ProjectFile) => void;
}) {
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError('');
    const res = await readProjectFile(rawText, password);
    setBusy(false);
    if (res.ok) {
      onDecrypted(res.project);
      return;
    }
    setError(
      res.error === 'wrong_password'
        ? t('settings.import.wrongPassword')
        : res.error === 'newer_version'
          ? t('settings.import.newerVersion')
          : t('settings.import.invalidFormat'),
    );
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('settings.import.decryptTitle')}
    >
      <form onSubmit={submit} className="flex flex-col gap-4">
        <Field label={t('export.password')}>
          {(id) => (
            <TextInput
              id={id}
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          )}
        </Field>
        {error && (
          <p role="alert" className="text-sm text-rose-300">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" variant="primary" disabled={busy || !password}>
            {t('settings.import.unlock')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

function ImportConfirmDialog({
  project,
  onClose,
  onDone,
  onError,
}: {
  project: ProjectFile;
  onClose: () => void;
  onDone: (message: string) => void;
  onError: (message: string) => void;
}) {
  const { t } = useI18n();
  const repo = useRepo();
  const isFullProject = project.scope === 'project';
  const [strategy, setStrategy] = useState<'replace' | 'merge'>(
    isFullProject ? 'replace' : 'merge',
  );
  const [busy, setBusy] = useState(false);

  async function confirm() {
    setBusy(true);
    try {
      if (isFullProject && strategy === 'replace') {
        await replaceAll(repo, project, {
          backup: async () => {
            const outcome = await downloadBackup(repo);
            if (outcome === 'cancelled') throw new Error('backup_cancelled');
          },
        });
        onDone(t('settings.import.replaced'));
      } else {
        const summary = await mergeInto(repo, project);
        onDone(
          t('settings.import.merged', {
            added: summary.added,
            updated: summary.updated,
            conflicts: summary.conflicts,
          }),
        );
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'backup_cancelled') {
        onError(t('settings.import.backupCancelled'));
      } else {
        onError(t('settings.import.failed'));
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('settings.import.confirmTitle')}
    >
      <div className="flex flex-col gap-4 text-sm">
        <p className="text-slate-300">
          {isFullProject
            ? t('settings.import.projectSummary', {
                trainees: project.trainees.filter((x) => !x.deletedAt).length,
                sessions: project.sessions.filter((x) => !x.deletedAt).length,
              })
            : t('settings.import.traineeSummary', {
                name: project.trainees[0]?.nickname ?? '',
                sessions: project.sessions.filter((x) => !x.deletedAt).length,
              })}
        </p>

        {isFullProject && (
          <fieldset className="flex flex-col gap-2">
            <legend className="mb-1 text-slate-300">{t('settings.import.mode')}</legend>
            <label className="flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border border-slate-700 p-3">
              <input
                type="radio"
                name="importStrategy"
                className="mt-1 size-5 accent-sky-400"
                checked={strategy === 'replace'}
                onChange={() => setStrategy('replace')}
              />
              <span className="flex flex-col font-medium">
                {t('settings.import.replace')}
                <small className="text-xs font-normal text-slate-400">
                  {t('settings.import.replaceHint')}
                </small>
              </span>
            </label>
            <label className="flex min-h-11 cursor-pointer items-start gap-2 rounded-lg border border-slate-700 p-3">
              <input
                type="radio"
                name="importStrategy"
                className="mt-1 size-5 accent-sky-400"
                checked={strategy === 'merge'}
                onChange={() => setStrategy('merge')}
              />
              <span className="flex flex-col font-medium">
                {t('settings.import.merge')}
                <small className="text-xs font-normal text-slate-400">
                  {t('settings.import.mergeHint')}
                </small>
              </span>
            </label>
          </fieldset>
        )}

        <div className="flex justify-end gap-2">
          <Button onClick={onClose}>{t('common.cancel')}</Button>
          <Button variant="primary" disabled={busy} onClick={() => void confirm()}>
            {t('settings.import.go')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
