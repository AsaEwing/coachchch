// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useSearch } from 'wouter';
import { resolveProfileId, traineeOverrideFor } from '../../domain/equipment';
import { exerciseName } from '../../domain/library';
import {
  applyProgressionToEntry,
  suggestProgression,
  type ProgressionSuggestion,
} from '../../domain/progression';
import { positionLabel, slotLabels } from '../../domain/program-ops';
import type { PlannedSet, Program } from '../../domain/schema/program';
import type { LoggedSet, Session } from '../../domain/schema/session';
import { DEFAULT_REST_ALERT, DEFAULT_REST_SEC, type Settings } from '../../domain/schema/settings';
import type { Trainee } from '../../domain/schema/trainee';
import {
  addEntry,
  addSet,
  afterSet,
  applySessionRestOverride,
  completeSet,
  detectPRs,
  finishSession,
  lastPerformance,
  removeEntry,
  replaceExercise,
  resolveSessionRestSec,
  skipSession,
  uncompleteSet,
  updateEntry,
  updateSet,
  type SetRef,
} from '../../domain/session-ops';
import { sessionVolume } from '../../domain/volume';
import { formatDate, formatDateTime, formatNumber, useI18n } from '../../i18n';
import { formatDurationText } from '../import-text/format';
import { Button } from '../../ui/Button';
import { ConfirmDialog, Dialog } from '../../ui/Dialog';
import { Field, NumberInput, TextArea } from '../../ui/Field';
import { useEquipmentProfiles, useRepo, useStoredSettings } from '../app/repo';
import { ExercisePicker } from '../exercises/ExercisePicker';
import { useLibrary } from '../exercises/library';
import { beep, primeAudio, vibrate } from './alert';
import { EntryCard } from './EntryCard';
import { useRestTimer } from './useRestTimer';
import { useWakeLock } from './useWakeLock';

const REST_PRESETS = [60, 90, 120, 180] as const;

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

/** The live training screen (§5.4, M11 A1–A7). Every change is saved immediately. */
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
  const search = useSearch();
  const importedNotice = new URLSearchParams(search).get('imported') === '1';
  const profiles = useEquipmentProfiles();
  const { byId } = useLibrary();
  const [session, setSession] = useState<Session>(initial);
  const [next, setNext] = useState<SetRef | null>(null);
  const [focusedSetId, setFocusedSetId] = useState<string | null>(null);
  const [picking, setPicking] = useState<null | 'add' | string>(null);
  const [confirm, setConfirm] = useState<null | 'finish' | 'skip'>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [restSheetOpen, setRestSheetOpen] = useState(false);
  const [restEntryId, setRestEntryId] = useState<string | null>(null);
  const [restDraftSec, setRestDraftSec] = useState<number>(
    settings.defaultRestSec ?? DEFAULT_REST_SEC,
  );
  const [restScope, setRestScope] = useState<'entry' | 'session'>('entry');
  const [revertedEntries, setRevertedEntries] = useState<Set<string>>(() => new Set());
  const [progressionToast, setProgressionToast] = useState<string>('');

  const stored = useLiveQuery(() => repo.sessionsOf(trainee.id), [repo, trainee.id]);
  const storedAutoProgression = useLiveQuery(() => repo.getAutoProgression(), [repo]);
  const autoProgression = storedAutoProgression ?? true;
  const history = useMemo(() => stored ?? [], [stored]);
  const alert = settings.restAlert ?? DEFAULT_REST_ALERT;
  const active = session.status === 'in_progress';
  useWakeLock(active);

  useEffect(() => {
    if (!progressionToast) return;
    const id = setTimeout(() => setProgressionToast(''), 3000);
    return () => clearTimeout(id);
  }, [progressionToast]);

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

  const { plannedRest, plannedSlotSets } = useMemo(() => {
    const restMap = new Map<string, number | null>();
    const slotMap = new Map<string, PlannedSet[]>();
    for (const w of program?.weeks ?? []) {
      for (const d of w.days) {
        for (const s of d.slots) {
          slotMap.set(s.id, s.sets);
          for (const p of s.sets) restMap.set(p.id, p.target.restSec);
        }
      }
    }
    return { plannedRest: restMap, plannedSlotSets: slotMap };
  }, [program]);

  const suggestionsByEntry = useMemo(() => {
    const map = new Map<string, ProgressionSuggestion>();
    if (!active || !autoProgression) return map;
    for (const entry of session.entries) {
      if (!entry.slotId) continue;
      const plannedSets = plannedSlotSets.get(entry.slotId);
      if (!plannedSets) continue;
      const ex = byId.get(entry.exerciseId);
      const sug = suggestProgression({
        plannedSets,
        history,
        trainee,
        exerciseId: entry.exerciseId,
        before: session.date,
        excludeSessionId: session.id,
        exerciseDefaultProfileId: ex?.defaultEquipmentProfileId,
        slotProfileId: entry.equipmentProfileId,
        profiles,
        displayUnit: settings.displayUnit,
      });
      if (sug) map.set(entry.id, sug);
    }
    return map;
  }, [
    active,
    autoProgression,
    session.entries,
    session.date,
    session.id,
    plannedSlotSets,
    history,
    trainee,
    byId,
    profiles,
    settings.displayUnit,
  ]);

  const volume = useMemo(
    () =>
      sessionVolume(session, {
        trainee,
        displayUnit: settings.displayUnit,
        exercise: (id) => {
          const ex = byId.get(id);
          return ex ? { loadType: ex.loadType, bodyweightFactor: ex.bodyweightFactor } : undefined;
        },
      }),
    [session, trainee, settings.displayUnit, byId],
  );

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
      : session.title || t('session.free');

  const nextSetNumber = useMemo(() => {
    if (!next) return null;
    const entry = session.entries.find((e) => e.id === next.entryId);
    if (!entry) return null;
    let workingIdx = 0;
    for (const s of entry.sets) {
      if (s.type !== 'warmup') workingIdx += 1;
      if (s.id === next.setId) return workingIdx || 1;
    }
    return null;
  }, [next, session.entries]);

  function toggle(entryId: string, set: LoggedSet) {
    if (set.completed) {
      update((s) => uncompleteSet(s, entryId, set.id));
      return;
    }
    primeAudio();
    const after = update((s) => completeSet(s, entryId, set.id, new Date().toISOString()));
    const entry = after.entries.find((e) => e.id === entryId);
    const defaultRest = settings.defaultRestSec ?? DEFAULT_REST_SEC;
    const result = afterSet(
      after,
      { entryId, setId: set.id },
      (x) =>
        entry
          ? resolveSessionRestSec({
              session: after,
              entry,
              plannedRestSec: x.plannedSetId ? (plannedRest.get(x.plannedSetId) ?? null) : null,
              defaultRestSec: defaultRest,
            })
          : null,
      defaultRest,
    );
    setNext(result.next);
    if (result.restSec) {
      setRestEntryId(entryId);
      setRestDraftSec(result.restSec);
      timer.start(result.restSec);
    }
  }

  function openRestSheet() {
    const targetEntryId = restEntryId ?? next?.entryId ?? session.entries[0]?.id ?? null;
    setRestEntryId(targetEntryId);
    setRestDraftSec(timer.total || (settings.defaultRestSec ?? DEFAULT_REST_SEC));
    setRestScope('entry');
    setRestSheetOpen(true);
  }

  function applyRestSheet() {
    const entryId = restEntryId ?? session.entries[0]?.id;
    if (entryId) {
      update((s) =>
        applySessionRestOverride(s, { restSec: restDraftSec, scope: restScope, entryId }),
      );
    }
    timer.start(restDraftSec);
    setRestSheetOpen(false);
  }

  async function saveAlert(patch: Partial<typeof alert>) {
    await repo.saveSettings({ ...settings, restAlert: { ...alert, ...patch } });
  }

  const backHref = settings.mode === 'solo' ? '/' : `/trainees/${trainee.id}`;

  function end(kind: 'finish' | 'skip') {
    const now = new Date().toISOString();
    update((s) => (kind === 'finish' ? finishSession(s, now) : skipSession(s, now)));
    timer.skip();
    navigate(backHref);
  }

  const bodyweight = session.bodyweight;

  return (
    <div className="flex flex-col gap-3 pb-28">
      <header className="sticky top-0 z-30 flex items-center gap-2 border-b border-slate-800 bg-slate-900/95 px-2 py-2 backdrop-blur">
        <Link
          href={backHref}
          aria-label={`${t('common.back')}：${trainee.nickname}`}
          className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg px-2 text-sm text-slate-200 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
        >
          ←
        </Link>
        <div className="min-w-0 flex-1 text-center">
          <h2 className="truncate text-base font-semibold text-slate-100">{title}</h2>
          <p className="truncate text-xs text-slate-400">
            {trainee.nickname}
            {session.startedAt && (active || session.endedAt) ? (
              <>
                {' · '}
                {t('session.elapsed')} <Elapsed from={session.startedAt} to={session.endedAt} />
              </>
            ) : (
              <>
                {' · '}
                {session.startedAt
                  ? formatDateTime(session.startedAt, locale)
                  : formatDate(session.date, locale)}
                {session.durationMin !== undefined && (
                  <>
                    {' · '}
                    {formatDurationText(session.durationMin, t)}
                  </>
                )}
              </>
            )}
            {' · '}
            {t('session.totalVolume', {
              volume: formatNumber(volume.value, locale, 0),
              unit: volume.unit,
            })}
          </p>
          {volume.missingBodyweightForBw && (
            <p className="truncate text-[11px] text-amber-200">{t('session.volumeMissingBw')}</p>
          )}
        </div>
        <Button
          variant="ghost"
          aria-label={t('session.menuSettings')}
          onClick={() => setMenuOpen(true)}
          className="shrink-0"
        >
          ⋯
        </Button>
      </header>

      <div className="flex flex-col gap-3 px-3">
        {importedNotice && (
          <p
            role="status"
            className="rounded-lg border border-[var(--accent)]/40 bg-[var(--accent-bg)] px-3 py-2 text-sm font-medium text-[var(--accent)]"
          >
            {t('textImport.importedBanner')}
          </p>
        )}
        {!active && (
          <p role="status" className="rounded-lg bg-slate-800 p-2 text-sm text-slate-300">
            {t(`session.status.${session.status}`)}
          </p>
        )}
        {active && autoProgression && suggestionsByEntry.size > 0 && (
          <p className="rounded-xl border border-[var(--accent)] bg-[var(--accent-dim)] px-3 py-2 text-xs text-[var(--text)]">
            {t('progression.banner')}
          </p>
        )}
        {progressionToast && (
          <p
            role="status"
            className="rounded-xl border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-xs font-medium text-[var(--text)]"
          >
            {progressionToast}
          </p>
        )}

        {session.entries.length === 0 && <p className="text-slate-400">{t('program.noSlots')}</p>}
        <ol className="flex flex-col gap-3">
          {session.entries.map((entry) => {
            const exercise = byId.get(entry.exerciseId);
            const profileId = resolveProfileId({
              exerciseDefault: exercise?.defaultEquipmentProfileId,
              traineeOverride: traineeOverrideFor(trainee, entry.exerciseId),
              slotOverride: entry.equipmentProfileId,
            });
            const suggestion = suggestionsByEntry.get(entry.id) ?? null;
            const entryTitle = exercise ? exerciseName(exercise, locale) : entry.exerciseId;
            let isReverted = revertedEntries.has(entry.id);
            if (!isReverted && suggestion) {
              const eligibleIdx = new Map<string, number>();
              suggestion.eligiblePlannedSetIds.forEach((pid, i) => eligibleIdx.set(pid, i));
              const hasDiff =
                suggestion.load.value !== suggestion.previousLoad.value ||
                suggestion.load.unit !== suggestion.previousLoad.unit ||
                suggestion.reps.some(
                  (r, i) => suggestion.previousReps[i] !== null && r !== suggestion.previousReps[i],
                );
              const uncompletedEligible = entry.sets.filter(
                (s) => !s.completed && s.plannedSetId && eligibleIdx.has(s.plannedSetId),
              );
              if (
                hasDiff &&
                uncompletedEligible.length > 0 &&
                uncompletedEligible.every((s) => {
                  const wi = eligibleIdx.get(s.plannedSetId!)!;
                  const prevR = suggestion.previousReps[wi];
                  return (
                    s.actual.load?.value === suggestion.previousLoad.value &&
                    s.actual.load?.unit === suggestion.previousLoad.unit &&
                    (prevR === null || prevR === undefined || s.actual.reps === prevR)
                  );
                })
              ) {
                isReverted = true;
              }
            }
            return (
              <EntryCard
                key={entry.id}
                entry={entry}
                label={labels.get(entry.id) ?? ''}
                exercise={exercise}
                original={entry.substitutedFrom ? byId.get(entry.substitutedFrom) : undefined}
                profile={profiles.find((p) => p.id === profileId) ?? null}
                defaultUnit={settings.displayUnit}
                plannedSets={entry.slotId ? plannedSlotSets.get(entry.slotId) : undefined}
                last={lastPerformance(history, trainee.id, entry.exerciseId, {
                  before: session.date,
                  excludeSessionId: session.id,
                })}
                next={next}
                focusedSetId={focusedSetId}
                prs={prs}
                suggestion={suggestion}
                reverted={isReverted}
                onRevertProgression={
                  suggestion
                    ? () => {
                        update((s) =>
                          updateEntry(s, entry.id, (e) =>
                            applyProgressionToEntry(e, suggestion, 'revert'),
                          ),
                        );
                        setRevertedEntries((prev) => new Set(prev).add(entry.id));
                        setProgressionToast(t('progression.toast.reverted', { name: entryTitle }));
                      }
                    : undefined
                }
                onReapplyProgression={
                  suggestion
                    ? () => {
                        update((s) =>
                          updateEntry(s, entry.id, (e) =>
                            applyProgressionToEntry(e, suggestion, 'apply'),
                          ),
                        );
                        setRevertedEntries((prev) => {
                          const nextSet = new Set(prev);
                          nextSet.delete(entry.id);
                          return nextSet;
                        });
                        setProgressionToast(t('progression.toast.applied', { name: entryTitle }));
                      }
                    : undefined
                }
                onFocusSet={setFocusedSetId}
                onSetChange={(setId, fn) => update((s) => updateSet(s, entry.id, setId, fn))}
                onToggle={(set) => toggle(entry.id, set)}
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
      </div>

      {timer.remaining !== null && (
        <div
          role="timer"
          aria-live="off"
          aria-label={t('session.rest')}
          className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t border-[var(--line)] bg-[var(--surface)] px-3 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom,0px))]"
        >
          <button
            type="button"
            onClick={openRestSheet}
            className="flex min-h-11 min-w-0 flex-1 flex-col items-start justify-center rounded-lg px-2 py-1 text-left hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            <span className="w-full truncate text-xs text-[var(--accent)]">
              {nextSetNumber
                ? t('session.restingNext', { n: nextSetNumber })
                : t('session.restingTap')}
            </span>
            <span className="text-2xl leading-tight font-bold text-[var(--text)] tabular-nums">
              {formatClock(timer.remaining)}
            </span>
          </button>
          <Button onClick={() => timer.add(15)} className="shrink-0">
            {t('session.add15s')}
          </Button>
          <Button onClick={timer.skip} className="shrink-0">
            {t('session.skipRest')}
          </Button>
        </div>
      )}

      <Dialog open={menuOpen} onOpenChange={setMenuOpen} title={t('session.menuSettings')}>
        <div className="flex flex-col gap-4">
          <Field
            label={t('session.bodyweightMenu', {
              unit: bodyweight?.unit ?? settings.displayUnit,
            })}
          >
            {(id) => (
              <NumberInput
                id={id}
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
            )}
          </Field>
          <fieldset className="flex flex-col gap-2 text-sm">
            <legend className="mb-1 text-xs text-slate-400">{t('session.alerts')}</legend>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5 accent-sky-400"
                checked={alert.vibrate}
                onChange={(e) => void saveAlert({ vibrate: e.target.checked })}
              />
              {t('session.vibrate')}
            </label>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                className="size-5 accent-sky-400"
                checked={alert.sound}
                onChange={(e) => void saveAlert({ sound: e.target.checked })}
              />
              {t('session.sound')}
            </label>
          </fieldset>
          <div className="flex justify-end">
            <Button variant="primary" onClick={() => setMenuOpen(false)}>
              {t('common.close')}
            </Button>
          </div>
        </div>
      </Dialog>

      <Dialog
        open={restSheetOpen}
        onOpenChange={setRestSheetOpen}
        title={t('session.restAdjustTitle')}
      >
        <div className="flex flex-col gap-4">
          <p className="text-xs text-slate-300">{t('session.restAdjustHint')}</p>
          <div className="grid grid-cols-4 gap-2">
            {REST_PRESETS.map((sec) => (
              <Button
                key={sec}
                variant={restDraftSec === sec ? 'primary' : 'secondary'}
                onClick={() => setRestDraftSec(sec)}
              >
                {sec}s
              </Button>
            ))}
          </div>
          <div className="flex items-center justify-center gap-3">
            <Button onClick={() => setRestDraftSec((s) => Math.max(15, s - 15))}>−15s</Button>
            <span className="min-w-20 text-center text-xl font-bold tabular-nums">
              {formatClock(restDraftSec)}
            </span>
            <Button onClick={() => setRestDraftSec((s) => s + 15)}>+15s</Button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Button
              variant={restScope === 'entry' ? 'primary' : 'secondary'}
              aria-pressed={restScope === 'entry'}
              onClick={() => setRestScope('entry')}
            >
              {t('session.restScopeEntry')}
            </Button>
            <Button
              variant={restScope === 'session' ? 'primary' : 'secondary'}
              aria-pressed={restScope === 'session'}
              onClick={() => setRestScope('session')}
            >
              {t('session.restScopeSession')}
            </Button>
          </div>
          <div className="flex justify-end gap-2">
            <Button onClick={() => setRestSheetOpen(false)}>{t('common.cancel')}</Button>
            <Button variant="primary" onClick={applyRestSheet}>
              {t('session.restApply')}
            </Button>
          </div>
        </div>
      </Dialog>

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
