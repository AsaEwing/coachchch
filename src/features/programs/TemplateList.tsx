// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import { Link } from 'wouter';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { useAllPrograms } from '../trainees/hooks';
import { NewProgramDialog } from './NewProgramDialog';

/** Programs that belong to no trainee and can be applied to anyone (§5.3 PG-3). */
export function TemplateList() {
  const { t } = useI18n();
  const programs = useAllPrograms();
  const [open, setOpen] = useState(false);
  const templates = (programs ?? [])
    .filter((p) => p.isTemplate)
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-4">
      <div className="flex items-center gap-2">
        <h2 className="mr-auto text-xl font-semibold">{t('template.list')}</h2>
        <Button variant="primary" onClick={() => setOpen(true)}>
          {t('template.new')}
        </Button>
      </div>
      {!programs ? (
        <p className="text-slate-400">{t('common.loading')}</p>
      ) : templates.length === 0 ? (
        <p className="text-slate-400">{t('template.empty')}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {templates.map((p) => (
            <li key={p.id}>
              <Link
                href={`/programs/${p.id}`}
                className="flex min-h-14 items-center justify-between gap-2 rounded-lg bg-slate-800 px-4 py-2 hover:bg-slate-700"
              >
                <span className="truncate font-medium">{p.name}</span>
                <span className="shrink-0 text-sm text-slate-400">
                  {t('program.weeks')} {p.weeks.length}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {open && <NewProgramDialog open onOpenChange={setOpen} traineeId={null} />}
    </div>
  );
}
