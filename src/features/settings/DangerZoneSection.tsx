// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import * as AlertDialog from '@radix-ui/react-alert-dialog';
import { useEffect, useState } from 'react';
import { useI18n } from '../../i18n';
import { wipeAllData, type Repository, type SaveOutcome } from '../../storage';
import { Button } from '../../ui/Button';
import { Field, TextInput } from '../../ui/Field';
import { downloadBackup } from '../app/backup';
import { useRepo } from '../app/repo';

function readOnline(): boolean {
  return typeof navigator === 'undefined' ? true : navigator.onLine;
}

const defaultReplaceHome = () => window.location.replace('/');

export interface DangerZoneProps {
  /** Test seam for backup export; defaults to `downloadBackup`. */
  exportBackup?: (repo: Repository) => Promise<SaveOutcome>;
  /** Test seam for wiping all on-device storage; defaults to `wipeAllData`. */
  performWipe?: (repo: Repository) => Promise<unknown>;
  /** Test seam for full reload to `/`; defaults to `window.location.replace('/')`. */
  replaceHome?: () => void;
}

/**
 * Settings "Danger zone" card with offline guard and two-step clear-all-data flow:
 * Step 1: Type confirmation word -> download full `.coachchch` backup (no wipe yet).
 * Step 2: Confirm backup is saved (or re-download) -> wipe IndexedDB, local/sessionStorage,
 *         Service Workers, Cache Storage, and hard-reload to `/`.
 */
export function DangerZoneSection({
  exportBackup = downloadBackup,
  performWipe = (repo) => wipeAllData(repo.db),
  replaceHome = defaultReplaceHome,
}: DangerZoneProps) {
  const { t } = useI18n();
  const repo = useRepo();
  const [online, setOnline] = useState(readOnline);
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<'confirm' | 'ready'>('confirm');
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState<'idle' | 'backup' | 'wipe'>('idle');
  const [error, setError] = useState('');

  useEffect(() => {
    const sync = () => setOnline(readOnline());
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  const confirmWord = t('settings.danger.confirmWord');
  const wordMatches = typed.trim() === confirmWord;

  function handleOpenChange(next: boolean) {
    if (busy !== 'idle') return;
    setOpen(next);
    if (!next) {
      setStep('confirm');
      setTyped('');
      setError('');
    }
  }

  async function runBackup(advanceToStep2: boolean) {
    if (!readOnline()) {
      setOnline(false);
      setError(t('settings.danger.offlineHint'));
      return;
    }
    setBusy('backup');
    setError('');
    try {
      const outcome = await exportBackup(repo);
      if (outcome === 'cancelled') {
        setError(t('settings.danger.backupCancelled'));
        return;
      }
      if (advanceToStep2) {
        setStep('ready');
      }
    } catch {
      setError(t('settings.danger.backupFailed'));
    } finally {
      setBusy('idle');
    }
  }

  async function runWipe() {
    if (!readOnline()) {
      setOnline(false);
      setError(t('settings.danger.offlineHint'));
      return;
    }
    setBusy('wipe');
    setError('');
    try {
      await performWipe(repo);
      replaceHome();
    } catch {
      setError(t('settings.danger.clearFailed'));
      setBusy('idle');
    }
  }

  return (
    <section
      aria-labelledby="settings-danger-heading"
      className="flex flex-col gap-3 rounded-xl border border-[var(--danger-text)] bg-[var(--surface)] p-4"
    >
      <h3
        id="settings-danger-heading"
        className="text-base font-semibold text-[var(--danger-text)]"
      >
        {t('settings.danger.title')}
      </h3>
      <p className="text-sm text-[var(--text2)]">{t('settings.danger.hint')}</p>

      {!online && (
        <p
          role="status"
          className="rounded-lg border border-[var(--danger-text)] bg-[var(--inset)] px-3 py-2 text-sm text-[var(--danger-text)]"
        >
          {t('settings.danger.offlineHint')}
        </p>
      )}

      <div>
        <Button variant="danger" disabled={!online} onClick={() => handleOpenChange(true)}>
          {t('settings.danger.action')}
        </Button>
      </div>

      <AlertDialog.Root open={open} onOpenChange={handleOpenChange}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-40 bg-black/60" />
          <AlertDialog.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col gap-4 overflow-y-auto rounded-t-2xl border border-[var(--line)] bg-[var(--bg)] p-4 text-[var(--text)] shadow-xl sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[min(36rem,calc(100vw-2rem))] sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl">
            {step === 'confirm' ? (
              <>
                <AlertDialog.Title className="text-lg font-semibold text-[var(--danger-text)]">
                  {t('settings.danger.confirmTitle')}
                </AlertDialog.Title>
                <AlertDialog.Description className="text-sm text-[var(--text2)]">
                  {t('settings.danger.confirmBody')}
                </AlertDialog.Description>
                <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-[var(--text)]">
                  <li>{t('settings.danger.itemDb')}</li>
                  <li>{t('settings.danger.itemPrefs')}</li>
                  <li>{t('settings.danger.itemCache')}</li>
                </ul>
                <p className="rounded-lg border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs leading-relaxed text-[var(--text2)]">
                  {t('settings.danger.backupNote')}
                </p>

                <Field label={t('settings.danger.confirmLabel', { word: confirmWord })}>
                  {(id) => (
                    <TextInput
                      id={id}
                      value={typed}
                      placeholder={confirmWord}
                      autoComplete="off"
                      disabled={busy !== 'idle'}
                      onChange={(e) => setTyped(e.target.value)}
                    />
                  )}
                </Field>

                {!online && (
                  <p role="alert" className="text-sm text-[var(--danger-text)]">
                    {t('settings.danger.offlineHint')}
                  </p>
                )}
                {error && (
                  <p role="alert" className="text-sm text-[var(--danger-text)]">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap justify-end gap-2">
                  <AlertDialog.Cancel asChild>
                    <Button disabled={busy !== 'idle'}>{t('common.cancel')}</Button>
                  </AlertDialog.Cancel>
                  <Button
                    variant="danger"
                    disabled={!online || !wordMatches || busy !== 'idle'}
                    onClick={() => void runBackup(true)}
                  >
                    {busy === 'backup'
                      ? t('settings.danger.downloading')
                      : t('settings.danger.downloadBackup')}
                  </Button>
                </div>
              </>
            ) : (
              <>
                <AlertDialog.Title className="text-lg font-semibold text-[var(--danger-text)]">
                  {t('settings.danger.step2Title')}
                </AlertDialog.Title>
                <AlertDialog.Description className="text-sm leading-relaxed text-[var(--text2)]">
                  {t('settings.danger.step2Body')}
                </AlertDialog.Description>

                {!online && (
                  <p role="alert" className="text-sm text-[var(--danger-text)]">
                    {t('settings.danger.offlineHint')}
                  </p>
                )}
                {error && (
                  <p role="alert" className="text-sm text-[var(--danger-text)]">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap justify-end gap-2">
                  <AlertDialog.Cancel asChild>
                    <Button disabled={busy !== 'idle'}>{t('common.cancel')}</Button>
                  </AlertDialog.Cancel>
                  <Button
                    disabled={!online || busy !== 'idle'}
                    onClick={() => void runBackup(false)}
                  >
                    {busy === 'backup'
                      ? t('settings.danger.downloading')
                      : t('settings.danger.redownload')}
                  </Button>
                  <Button
                    variant="danger"
                    disabled={!online || busy !== 'idle'}
                    onClick={() => void runWipe()}
                  >
                    {busy === 'wipe'
                      ? t('settings.danger.clearing')
                      : t('settings.danger.confirmClear')}
                  </Button>
                </div>
              </>
            )}
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </section>
  );
}
