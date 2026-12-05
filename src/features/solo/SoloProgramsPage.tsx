// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useState } from 'react';
import { Link } from 'wouter';
import type { Settings } from '../../domain/schema/settings';
import { resolveActiveProgram } from '../../domain/solo-today';
import { useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { useSoloTrainee } from '../app/repo';
import { CopyProgramDialog, NewProgramDialog } from '../programs/NewProgramDialog';
import { progressLabel, useAllPrograms, useAllSessions } from '../trainees/hooks';
import { SoloSelfRepair } from '../trainees/SoloSelfRepair';

/**
 * Solo mode "Programs" tab (/programs; M13 §C):
 * Consolidates personal programs, templates, 1RM calculator, and profile/export links.
 */
export function SoloProgramsPage({ settings }: { settings: Settings }) {
  const { t } = useI18n();
  const trainee = useSoloTrainee();
  const programs = useAllPrograms();
  const sessions = useAllSessions();
  const [newOpen, setNewOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [newTemplateOpen, setNewTemplateOpen] = useState(false);

  if (trainee === undefined || programs === undefined || sessions === undefined) {
    return <p className="p-4 text-[var(--muted)]">{t('common.loading')}</p>;
  }
  if (trainee === null) {
    return <SoloSelfRepair settings={settings} />;
  }

  const own = programs
    .filter((p) => !p.isTemplate && p.traineeId === trainee.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const templates = programs
    .filter((p) => p.isTemplate)
    .sort((a, b) => a.name.localeCompare(b.name));
  const mine = sessions.filter((s) => s.traineeId === trainee.id);
  const active = resolveActiveProgram(own, mine);

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 px-4 py-4">
      <h2 className="text-2xl font-bold tracking-tight">{t('soloPrograms.title')}</h2>

      {/* My programs */}
      <section aria-labelledby="solo-my-programs" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id="solo-my-programs" className="mr-auto text-base font-semibold">
            {t('soloPrograms.myPrograms')}
          </h3>
          {templates.length > 0 && (
            <Button onClick={() => setTemplateOpen(true)}>{t('program.fromTemplate')}</Button>
          )}
          <Button variant="primary" onClick={() => setNewOpen(true)}>
            {t('program.new')}
          </Button>
        </div>

        {own.length === 0 ? (
          <p className="rounded-xl border border-[var(--line)] bg-[var(--surface)] p-4 text-sm text-[var(--muted)]">
            {t('program.empty')}
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {own.map((p) => {
              const isActive = active?.id === p.id;
              return (
                <li key={p.id}>
                  <Link
                    href={`/programs/${p.id}`}
                    className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2 hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="truncate font-medium text-[var(--text)]">{p.name}</span>
                      {isActive && (
                        <span className="shrink-0 rounded bg-[var(--accent)] px-1.5 py-0.5 text-[11px] font-bold text-[var(--on)]">
                          {t('soloPrograms.activeBadge')}
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 text-xs text-[var(--muted)]">
                      {progressLabel(p, mine) ?? t('program.done')}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Templates */}
      <section aria-labelledby="solo-templates" className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <h3 id="solo-templates" className="mr-auto text-base font-semibold">
            {t('template.list')}
          </h3>
          <Button onClick={() => setNewTemplateOpen(true)}>{t('template.new')}</Button>
        </div>
        {templates.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">{t('template.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {templates.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/programs/${p.id}`}
                  className="flex min-h-14 items-center justify-between gap-2 rounded-xl border border-[var(--line)] bg-[var(--surface)] px-4 py-2 hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                >
                  <span className="truncate font-medium text-[var(--text)]">{p.name}</span>
                  <span className="shrink-0 text-xs text-[var(--muted)]">
                    {t('program.weeks')} {p.weeks.length}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Tools & Profile */}
      <section aria-labelledby="solo-tools" className="flex flex-col gap-2">
        <h3 id="solo-tools" className="text-base font-semibold">
          {t('soloPrograms.tools')}
        </h3>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <Link
            href="/tools/1rm"
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {t('nav.calculator')}
          </Link>
          <Link
            href={`/trainees/${trainee.id}/progress`}
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {t('soloPrograms.progressLink')}
          </Link>
          <Link
            href={`/trainees/${trainee.id}`}
            className="inline-flex min-h-12 items-center justify-center rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {t('soloPrograms.profileLink')}
          </Link>
        </div>
      </section>

      {newOpen && <NewProgramDialog open onOpenChange={setNewOpen} traineeId={trainee.id} />}
      {newTemplateOpen && (
        <NewProgramDialog open onOpenChange={setNewTemplateOpen} traineeId={null} />
      )}
      {templateOpen && (
        <CopyProgramDialog
          open
          onOpenChange={setTemplateOpen}
          title={t('program.fromTemplate')}
          sources={templates}
          targets={[trainee]}
        />
      )}
    </div>
  );
}
