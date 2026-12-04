// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { backupReminder } from '../../domain/backup';
import type { Settings } from '../../domain/schema/settings';
import { useI18n } from '../../i18n';
import { getBackupState, markFirstPromptShown, snoozeBackupReminder } from '../../storage';
import { Button } from '../../ui/Button';
import { downloadBackup } from './backup';
import { useRepo } from './repo';

/** Top-of-app backup reminder banner (§6.4): first-backup prompt or overdue warning. */
export function BackupBanner({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const repo = useRepo();
  const [busy, setBusy] = useState(false);

  const data = useLiveQuery(async () => {
    const [state, sessions] = await Promise.all([getBackupState(repo.db), repo.list('sessions')]);
    const completedSessions = sessions.filter((s) => s.status === 'completed').length;
    return { state, completedSessions };
  }, [repo]);

  if (!data) return null;

  const reminder = backupReminder(data.state, {
    reminderDays: settings.backupReminderDays,
    completedSessions: data.completedSessions,
    now: new Date(),
  });
  if (reminder.kind === 'none') return null;

  async function backupNow() {
    setBusy(true);
    try {
      const outcome = await downloadBackup(repo);
      if (outcome !== 'cancelled' && reminder.kind === 'first') {
        await markFirstPromptShown(repo.db);
      }
    } finally {
      setBusy(false);
    }
  }

  async function dismiss() {
    if (reminder.kind === 'first') {
      await markFirstPromptShown(repo.db);
    } else {
      await snoozeBackupReminder(repo.db, new Date());
    }
  }

  return (
    <div
      role="status"
      className="border-b border-amber-500/30 bg-amber-500/15 px-4 py-2 text-sm text-amber-200"
    >
      <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-2">
        <p className="min-w-0 flex-1">
          {reminder.kind === 'first'
            ? t('backup.banner.first')
            : t('backup.banner.overdue', { days: reminder.days, changes: reminder.changes })}
        </p>
        <div className="flex flex-wrap gap-2">
          <Button variant="primary" disabled={busy} onClick={() => void backupNow()}>
            {t('backup.banner.now')}
          </Button>
          <Button variant="secondary" disabled={busy} onClick={() => void dismiss()}>
            {reminder.kind === 'first' ? t('backup.banner.dismiss') : t('backup.banner.later')}
          </Button>
        </div>
      </div>
    </div>
  );
}
