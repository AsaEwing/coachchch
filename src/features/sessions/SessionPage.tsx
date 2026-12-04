// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'wouter';
import { bodyweightKgFor, setE1rm, type Estimate } from '../../domain/e1rm';
import { resolveProfileId, traineeOverrideFor } from '../../domain/equipment';
import { positionLabel, slotLabels } from '../../domain/program-ops';
import type { Program } from '../../domain/schema/program';
import type { LoggedSet, Session } from '../../domain/schema/session';
import { DEFAULT_REST_ALERT, DEFAULT_REST_SEC, type Settings } from '../../domain/schema/settings';
import type { Trainee } from '../../domain/schema/trainee';
import {
  addEntry,
  addSet,
  afterSet,
  completeSet,
  detectPRs,
  finishSession,
  lastPerformance,
  removeEntry,
  removeSet,
  replaceExercise,
  skipSession,
  uncompleteSet,
  updateSet,
  type SetRef,
} from '../../domain/session-ops';
import { formatDate, useI18n } from '../../i18n';
import { Button } from '../../ui/Button';
import { ConfirmDialog } from '../../ui/Dialog';
import { NumberInput, TextArea } from '../../ui/Field';
import { useEquipmentProfiles, useRepo, useStoredSettings } from '../app/repo';
import { ExercisePicker } from '../exercises/ExercisePicker';
import { useLibrary } from '../exercises/library';
import { beep, primeAudio, vibrate } from './alert';
import { EntryCard } from './EntryCard';
import { useRestTimer } from './useRestTimer';
import { useWakeLock } from './useWakeLock';

export function SessionPage({ sessionId }: { sessionId: string }) {
  const { t } = useI18n();
  const repo = useRepo();
  const settings = useStoredSettings();
  const session = useLiveQuery(
    async () => (await repo.get('sessions', sessionId)) ?? null,
    [repo, sessionId],
  );
  const trainee = useLiveQuery(
    async () => (session ? ((await repo.get('trainees', session.traineeId)) ?? null) : undefined),
    [repo, session?.traineeId],
  );
  const program = useLiveQuery(
    async () =>
      session?.programId ? ((await repo.get('programs', session.programId)) ?? null) : null,
    [repo, session?.programId],
  );
  if (session === undefined || trainee === undefined || program === undefined || !settings) {
    return <p className="p-4 text-slate-400">{t('common.loading')}</p>;
  }
  if (session === null || trainee === null) {
    return <p className="p-4 text-slate-400">{t('session.notFound')}</p>;
  }
  return (
    <Logger
      key={session.id}
      initial={session}
      trainee={trainee}
      program={program}
      settings={settings}
    />
  );
}

function formatClock(totalSec: number): string {
  const sec = Math.max(0, Math.floor(totalSec));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  const mm = String(m).padStart(h ? 2 : 1, '0');
  return `${h ? `${h}:` : ''}${mm}:${String(s).padStart(2, '0')}`;
}

function Elapsed({ from, to }: { from: string; to: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (to) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [to]);
  const end = to ? Date.parse(to) : now;
  return <span className="tabular-nums">{formatClock((end - Date.parse(from)) / 1000)}</span>;
}

/** The live training screen (§5.4). Every change is saved immediately. */
function Logger({
  initial,
  trainee,
  program,
  settings,
}: {
  initial: Session;
  trainee: Trainee;
  program: Program | null;
  settings: Settings;
}) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const [, navigate] = useLocation();
  const profiles = useEquipmentProfiles();
  const { byId } = useLibrary();
  const [session, setSession] = useState<Session>(initial);
  const [next, setNext] = useState<SetRef | null>(null);
  const [picking, setPicking] = useState<null | 'add' | string>(null);
  const [confirm, setConfirm] = useState<null | 'finish' | 'skip'>(null);
  const stored = useLiveQuery(() => repo.sessionsOf(trainee.id), [repo, trainee.id]);
  const history = useMemo(() => stored ?? [], [stored]);
  const alert = settings.restAlert ?? DEFAULT_REST_ALERT;
  const active = session.status === 'in_progress';
  useWakeLock(active);

  const latest = useRef(session);
  function update(fn: (s: Session) => Session): Session {
    const value = fn(latest.current);
    latest.current = value;
    setSession(value);
    void repo.save('sessions', value);
    return value;
  }

  const timer = useRestTimer(session.id, () => {
    if (alert.vibrate) vibrate();
    if (alert.sound) beep();
  });

  const plannedRest = useMemo(() => {
    const map = new Map<string, number | null>();
    for (const w of program?.weeks ?? [])
      for (const d of w.days)
        for (const s of d.slots) for (const p of s.sets) map.set(p.id, p.target.restSec);
    return map;
  }, [program]);

  const e1rms = useMemo(() => {
    const map = new Map<string, Estimate>();
    const options = { formula: settings.e1rmFormula, useRpe: settings.e1rmUseRpe };
    const bodyweightKg = bodyweightKgFor(session, trainee);
    for (const entry of session.entries) {
      const loadType = byId.get(entry.exerciseId)?.loadType ?? 'load';
      for (const set of entry.sets) {
        const e = setE1rm(set, { loadType, bodyweightKg }, options);
        if (e) map.set(set.id, e);
      }
    }
    return map;
  }, [session, trainee, byId, settings.e1rmFormula, settings.e1rmUseRpe]);

  const prs = useMemo(
    () =>
      detectPRs(session, history, {
        trainee,
        loadType: (id) => byId.get(id)?.loadType ?? 'load',
        options: { formula: settings.e1rmFormula, useRpe: settings.e1rmUseRpe },
      }),
    [session, history, trainee, byId, settings.e1rmFormula, settings.e1rmUseRpe],
  );

  const labels = slotLabels(session.entries);
  const week = program?.weeks.find((w) => w.id === session.weekId);
  const day = week?.days.find((d) => d.id === session.dayId);
  const title =
    week && day
      ? `${positionLabel({ weekIndex: week.index, dayIndex: day.index })}${day.name ? ` ${day.name}` : ''}`
      : t('session.free');

  function toggle(entryId: string, set: LoggedSet) {
    if (set.completed) {
      update((s) => uncompleteSet(s, entryId, set.id));
      return;
    }
    primeAudio();
    const after = update((s) => completeSet(s, entryId, set.id, new Date().toISOString()));
    const result = afterSet(
      after,
      { entryId, setId: set.id },
      (x) => (x.plannedSetId ? (plannedRest.get(x.plannedSetId) ?? null) : null),
      settings.defaultRestSec ?? DEFAULT_REST_SEC,
    );
    setNext(result.next);
    if (result.restSec) timer.start(result.restSec);
  }

  async function saveAlert(patch: Partial<typeof alert>) {
    await repo.saveSettings({ ...settings, restAlert: { ...alert, ...patch } });
  }

  function end(kind: 'finish' | 'skip') {
    const now = new Date().toISOString();
    update((s) => (kind === 'finish' ? finishSession(s, now) : skipSession(s, now)));
    timer.skip();
    navigate(`/trainees/${trainee.id}`);
  }

  const bodyweight = session.bodyweight;

  return (
    <div className="flex flex-col gap-4 p-4 pb-28">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Link
          href={`/trainees/${trainee.id}`}
          className="inline-flex min-h-11 items-center rounded-lg px-2 text-sm text-slate-300 hover:bg-slate-800"
        >
          ← {trainee.nickname}
        </Link>
        <h2 className="mr-auto text-xl font-semibold">{title}</h2>
        <span className="text-sm text-slate-400">{formatDate(session.date, locale)}</span>
        {session.startedAt && (
          <span className="text-sm text-slate-300">
            {t('session.elapsed')} <Elapsed from={session.startedAt} to={session.endedAt} />
          </span>
        )}
      </div>
      {!active && (
        <p role="status" className="rounded-lg bg-slate-800 p-2 text-sm text-slate-300">
          {t(`session.status.${session.status}`)}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <label className="flex w-36 flex-col gap-1 text-xs text-slate-400">
          {t('trainee.bodyweight')}（{bodyweight?.unit ?? settings.displayUnit}）
          <NumberInput
            decimal
            value={bodyweight?.value ?? null}
            onValueChange={(v) =>
              update((s) => ({
                ...s,
                bodyweight:
                  v !== null && v > 0
                    ? { value: v, unit: s.bodyweight?.unit ?? settings.displayUnit }
                    : null,
              }))
            }
          />
        </label>
        <fieldset className="flex gap-3 text-sm">
          <legend className="sr-only">{t('session.alerts')}</legend>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5 accent-sky-400"
              checked={alert.vibrate}
              onChange={(e) => void saveAlert({ vibrate: e.target.checked })}
            />
            {t('session.vibrate')}
          </label>
          <label className="flex min-h-11 items-center gap-2">
            <input
              type="checkbox"
              className="size-5 accent-sky-400"
              checked={alert.sound}
              onChange={(e) => void saveAlert({ sound: e.target.checked })}
            />
            {t('session.sound')}
          </label>
        </fieldset>
      </div>

      {session.entries.length === 0 && <p className="text-slate-400">{t('program.noSlots')}</p>}
      <ol className="flex flex-col gap-3">
        {session.entries.map((entry) => {
          const exercise = byId.get(entry.exerciseId);
          const profileId = resolveProfileId({
            exerciseDefault: exercise?.defaultEquipmentProfileId,
            traineeOverride: traineeOverrideFor(trainee, entry.exerciseId),
            slotOverride: entry.equipmentProfileId,
          });
          return (
            <EntryCard
              key={entry.id}
              entry={entry}
              label={labels.get(entry.id) ?? ''}
              exercise={exercise}
              original={entry.substitutedFrom ? byId.get(entry.substitutedFrom) : undefined}
              profile={profiles.find((p) => p.id === profileId) ?? null}
              defaultUnit={settings.displayUnit}
              last={lastPerformance(history, trainee.id, entry.exerciseId, {
                before: session.date,
                excludeSessionId: session.id,
              })}
              next={next}
              prs={prs}
              e1rms={e1rms}
              onSetChange={(setId, fn) => update((s) => updateSet(s, entry.id, setId, fn))}
              onToggle={(set) => toggle(entry.id, set)}
              onRemoveSet={(setId) => update((s) => removeSet(s, entry.id, setId))}
              onAddSet={() => update((s) => addSet(s, entry.id))}
              menu={[
                { label: t('slot.replace'), onSelect: () => setPicking(entry.id) },
                {
                  label: t('slot.remove'),
                  danger: true,
                  onSelect: () => update((s) => removeEntry(s, entry.id)),
                },
              ]}
            />
          );
        })}
      </ol>
      <Button onClick={() => setPicking('add')}>＋ {t('program.addExercise')}</Button>

      <label className="flex flex-col gap-1 text-sm text-slate-300">
        {t('session.note')}
        <TextArea
          value={session.note}
          onChange={(e) => update((s) => ({ ...s, note: e.target.value }))}
        />
      </label>

      {active && (
        <div className="flex flex-wrap justify-end gap-2">
          <Button onClick={() => setConfirm('skip')}>{t('session.skip')}</Button>
          <Button variant="primary" onClick={() => setConfirm('finish')}>
            {t('session.finish')}
          </Button>
        </div>
      )}

      {timer.remaining !== null && (
        <div
          role="timer"
          aria-live="off"
          aria-label={t('session.rest')}
          className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-3 border-t border-slate-700 bg-slate-900/95 px-4 py-3 backdrop-blur"
        >
          <span className="text-sm text-slate-300">{t('session.rest')}</span>
          <span className="text-3xl font-bold tabular-nums">{formatClock(timer.remaining)}</span>
          <span className="ml-auto" />
          <Button onClick={() => timer.add(15)}>+15 s</Button>
          <Button onClick={timer.skip}>{t('session.skipRest')}</Button>
        </div>
      )}

      {picking !== null && (
        <ExercisePicker
          open
          onOpenChange={(open) => !open && setPicking(null)}
          onPick={(e) =>
            update((s) =>
              picking === 'add' ? addEntry(s, e.id) : replaceExercise(s, picking, e.id),
            )
          }
        />
      )}
      <ConfirmDialog
        open={confirm !== null}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={confirm === 'skip' ? t('session.skipTitle') : t('session.finishTitle')}
        description={confirm === 'skip' ? t('session.skipBody') : t('session.finishBody')}
        confirmLabel={confirm === 'skip' ? t('session.skip') : t('session.finish')}
        onConfirm={() => end(confirm ?? 'finish')}
      />
    </div>
  );
}
