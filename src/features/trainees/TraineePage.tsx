// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import { latestBodyweight } from '../../domain/trainee-ops';
import type { Trainee } from '../../domain/schema/trainee';
import { formatDate, formatNumber, formatWeight, useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/Dialog';
import { Field, TextInput } from '../../ui/Field';
import { downloadBackup } from '../app/backup';
import { useRepo, useStoredSettings } from '../app/repo';
import { CopyProgramDialog, NewProgramDialog } from '../programs/NewProgramDialog';
import { TraineeExport } from '../export/TraineeExport';
import { ProgramCompletion } from '../progress/ProgramCompletion';
import { SessionHistory } from '../progress/SessionHistory';
import { StartSessionDialog } from '../sessions/StartSessionDialog';
import { programsOf, progressLabel, useAllPrograms, useAllSessions } from './hooks';
import { SoloSelfRepair } from './SoloSelfRepair';

export function TraineePage({ traineeId }: { traineeId: string }) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const settings = useStoredSettings();
  const trainee = useLiveQuery(
    async () => (await repo.get('trainees', traineeId)) ?? null,
    [repo, traineeId],
  );
  const programs = useAllPrograms();
  const sessions = useAllSessions();
  const [newOpen, setNewOpen] = useState(false);
  const [templateOpen, setTemplateOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [startOpen, setStartOpen] = useState(false);

  if (trainee === undefined || settings === undefined || sessions === undefined) {
    return <p className="p-4 text-slate-400">{t('common.loading')}</p>;
  }
  if (trainee === null) {
    if (settings?.mode === 'solo') {
      return <SoloSelfRepair settings={settings} />;
    }
    return (
      <div className="flex flex-col items-start gap-3 p-4">
        <p className="text-slate-400">{t('trainee.notFound')}</p>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-lg bg-[var(--surface)] px-3 text-sm font-medium text-[var(--text)] hover:bg-[var(--inset)]"
        >
          {t('trainee.backToList')}
        </Link>
      </div>
    );
  }

  const coach = settings?.mode === 'coach';
  const own = programsOf(programs ?? [], trainee.id);
  const templates = (programs ?? []).filter((p) => p.isTemplate);
  const weight = latestBodyweight(trainee);
  const mine = (sessions ?? []).filter((s) => s.traineeId === trainee.id);
  const ongoing = mine
    .filter((s) => s.status === 'in_progress')
    .sort((a, b) => b.date.localeCompare(a.date))[0];
  const nextLabel = own[0] ? progressLabel(own[0], mine) : null;
  const details: [string, string][] = [
    [t('trainee.sex'), trainee.sex ? t(`trainee.sex.${trainee.sex}`) : '—'],
    [t('trainee.birthYear'), trainee.birthYear ? String(trainee.birthYear) : '—'],
    [t('trainee.heightCm'), trainee.heightCm ? formatNumber(trainee.heightCm, locale, 1) : '—'],
    [
      t('trainee.bodyweight'),
      weight
        ? `${formatWeight(weight.weight.value, weight.weight.unit, locale)}（${formatDate(weight.date, locale)}）`
        : '—',
    ],
  ];

  return (
    <div className="flex flex-col gap-6 p-4">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="mr-auto text-2xl font-semibold break-all">
          {trainee.nickname}
          {trainee.archived && (
            <span className="ml-2 rounded bg-slate-700 px-2 py-0.5 align-middle text-xs text-slate-300">
              {t('trainee.archived')}
            </span>
          )}
        </h2>
        <Link
          href={`/trainees/${trainee.id}/edit`}
          className="inline-flex min-h-11 items-center rounded-lg bg-slate-700 px-3 text-sm hover:bg-slate-600"
        >
          {t('common.edit')}
        </Link>
        {coach && (
          <>
            <Button
              onClick={() => repo.save('trainees', { ...trainee, archived: !trainee.archived })}
            >
              {trainee.archived ? t('trainee.unarchive') : t('trainee.archive')}
            </Button>
            <Button variant="danger" onClick={() => setDeleteOpen(true)}>
              {t('trainee.delete')}
            </Button>
          </>
        )}
      </div>

      <section aria-label={t('session.today')} className="flex flex-col gap-2">
        {ongoing ? (
          <Link
            href={`/sessions/${ongoing.id}`}
            className="inline-flex min-h-14 items-center justify-center rounded-xl bg-sky-500 px-4 text-lg font-semibold text-slate-950 hover:bg-sky-400"
          >
            {t('session.resume')}（{formatDate(ongoing.date, locale)}）
          </Link>
        ) : (
          <Button
            variant="primary"
            className="min-h-14 rounded-xl text-lg"
            disabled={!settings}
            onClick={() => setStartOpen(true)}
          >
            {t('session.start')}
            {nextLabel && `（${nextLabel}）`}
          </Button>
        )}
      </section>

      <section aria-labelledby="trainee-details" className="flex flex-col gap-2">
        <h3 id="trainee-details" className="text-sm font-semibold text-slate-400">
          {t('trainee.details')}
        </h3>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 sm:grid-cols-4">
          {details.map(([k, v]) => (
            <div key={k}>
              <dt className="text-xs text-slate-400">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {trainee.notes && <p className="whitespace-pre-wrap text-slate-300">{trainee.notes}</p>}
      </section>

      <section aria-labelledby="trainee-programs" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <h3 id="trainee-programs" className="mr-auto text-lg font-semibold">
            {t('program.list')}
          </h3>
          {templates.length > 0 && (
            <Button onClick={() => setTemplateOpen(true)}>{t('program.fromTemplate')}</Button>
          )}
          <Button variant="primary" onClick={() => setNewOpen(true)}>
            {t('program.new')}
          </Button>
        </div>
        {own.length === 0 ? (
          <p className="text-slate-400">{t('program.empty')}</p>
        ) : (
          <ul className="flex flex-col gap-2">
            {own.map((p) => (
              <li key={p.id}>
                <Link
                  href={`/programs/${p.id}`}
                  className="flex min-h-14 items-center justify-between gap-2 rounded-lg bg-slate-800 px-4 py-2 hover:bg-slate-700"
                >
                  <span className="truncate font-medium">{p.name}</span>
                  <span className="shrink-0 text-sm text-sky-200">
                    {progressLabel(p, sessions ?? []) ?? t('program.done')}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ProgramCompletion programs={own} sessions={mine} />

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Link
          href={`/trainees/${trainee.id}/analysis`}
          className="inline-flex min-h-12 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] px-4 font-medium text-[var(--text)] hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          {t('analysis.open')}
        </Link>
        <Link
          href={`/trainees/${trainee.id}/progress`}
          className="inline-flex min-h-12 items-center justify-center rounded-lg border border-[var(--line)] bg-[var(--surface)] px-4 font-medium text-[var(--text)] hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
        >
          {t('progress.open')}
        </Link>
      </div>

      {settings && (
        <TraineeExport trainee={trainee} sessions={mine} programs={own} settings={settings} />
      )}

      <SessionHistory sessions={mine} programs={own} />

      {newOpen && <NewProgramDialog open onOpenChange={setNewOpen} traineeId={trainee.id} />}
      {templateOpen && (
        <CopyProgramDialog
          open
          onOpenChange={setTemplateOpen}
          title={t('program.fromTemplate')}
          sources={templates}
          targets={[trainee]}
        />
      )}
      {deleteOpen && <DeleteTraineeDialog trainee={trainee} onOpenChange={setDeleteOpen} />}
      {startOpen && settings && (
        <StartSessionDialog
          open
          onOpenChange={setStartOpen}
          trainee={trainee}
          programs={own}
          sessions={mine}
          settings={settings}
        />
      )}
    </div>
  );
}

/** Delete with typed confirmation; a full backup is saved first (§5.1 ST-1, §12). */
export function DeleteTraineeDialog({
  trainee,
  onOpenChange,
}: {
  trainee: Trainee;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useI18n();
  const repo = useRepo();
  const [, navigate] = useLocation();
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function confirm() {
    setBusy(true);
    setError('');
    const outcome = await downloadBackup(repo);
    if (outcome === 'cancelled') {
      setError(t('trainee.backupCancelled'));
      setBusy(false);
      return;
    }
    const programs = (await repo.list('programs')).filter((p) => p.traineeId === trainee.id);
    const sessions = await repo.sessionsOf(trainee.id);
    for (const p of programs) await repo.remove('programs', p.id);
    for (const s of sessions) await repo.remove('sessions', s.id);
    await repo.remove('trainees', trainee.id);
    onOpenChange(false);
    navigate('/');
  }

  return (
    <ConfirmDialog
      open
      onOpenChange={onOpenChange}
      title={t('trainee.deleteTitle', { name: trainee.nickname })}
      description={t('trainee.deleteBody')}
      confirmLabel={t('trainee.deleteAction')}
      confirmDisabled={busy || typed.trim() !== trainee.nickname}
      onConfirm={() => void confirm()}
    >
      <Field label={t('trainee.deleteConfirm')}>
        {(id) => (
          <TextInput
            id={id}
            value={typed}
            autoComplete="off"
            onChange={(e) => setTyped(e.target.value)}
          />
        )}
      </Field>
      {error && (
        <p role="alert" className="text-sm text-rose-300">
          {error}
        </p>
      )}
    </ConfirmDialog>
  );
}
