// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useLocation } from 'wouter';
import {
  MUSCLE_GROUPS,
  resolveWeeklyTargets,
  weeklyMuscleVolume,
} from '../../domain/muscle-volume';
import { formatRepsRange, positionLabel } from '../../domain/program-ops';
import type { Program, ProgramDay, Slot } from '../../domain/schema/program';
import type { Settings } from '../../domain/schema/settings';
import { startSession } from '../../domain/session-ops';
import {
  computeWeekCheckStrip,
  estimateWorkoutMinutes,
  lastTrainedDateForDay,
  recentCompletedSessions,
  resolveActiveProgram,
  resolveNextWorkoutDay,
} from '../../domain/solo-today';
import { sessionVolume } from '../../domain/volume';
import { formatNumber, formatShortDate, useI18n, type MessageKey } from '../../i18n';
import { Button } from '../../ui/Button';
import { Dialog } from '../../ui/Dialog';
import { useEquipmentProfiles, useRepo, useSoloTrainee } from '../app/repo';
import { useLibrary } from '../exercises/library';
import { NewProgramDialog } from '../programs/NewProgramDialog';
import { todayLocal } from '../trainees/draft';
import { useAllPrograms, useAllSessions } from '../trainees/hooks';
import { SoloSelfRepair } from '../trainees/SoloSelfRepair';

function formatSlotSummary(
  slot: Slot,
  t: (k: MessageKey, p?: Record<string, string | number>) => string,
): string {
  const working = slot.sets.filter((s) => s.type !== 'warmup');
  const sets = working.length > 0 ? working : slot.sets;
  if (sets.length === 0) return '—';
  const first = sets[0]!.target;
  if (first.reps) {
    return `${sets.length} × ${formatRepsRange(first.reps)}`;
  }
  if (first.durationSec != null) {
    return t('wizard.preview.setsTime', { sets: sets.length, sec: first.durationSec });
  }
  return `${sets.length}`;
}

/** Solo mode "Today" home page (/ in solo mode; M13 §B). */
export function TodayPage({ settings }: { settings: Settings }) {
  const { t, locale } = useI18n();
  const repo = useRepo();
  const [, navigate] = useLocation();
  const trainee = useSoloTrainee();
  const programs = useAllPrograms();
  const sessions = useAllSessions();
  const profiles = useEquipmentProfiles();
  const { byId } = useLibrary();
  const customExercises = useLiveQuery(() => repo.list('customExercises'), [repo]);

  const [swapOpen, setSwapOpen] = useState(false);
  const [newProgOpen, setNewProgOpen] = useState(false);
  const [override, setOverride] = useState<{ programId: string; dayId: string } | null>(null);
  const [starting, setStarting] = useState(false);

  if (trainee === undefined || programs === undefined || sessions === undefined) {
    return <p className="p-4 text-[var(--muted)]">{t('common.loading')}</p>;
  }
  if (trainee === null) {
    return <SoloSelfRepair settings={settings} />;
  }

  const today = todayLocal();
  const ownPrograms = programs.filter((p) => !p.isTemplate && p.traineeId === trainee.id);
  const mine = sessions.filter((s) => s.traineeId === trainee.id);
  const ongoing = mine
    .filter((s) => s.status === 'in_progress')
    .sort((a, b) => b.date.localeCompare(a.date))[0];

  const activeProgram = resolveActiveProgram(ownPrograms, mine);
  const defaultNext = activeProgram ? resolveNextWorkoutDay(activeProgram, mine) : null;

  // Apply user's temporary "Switch day" pick if valid
  let displayProgram: Program | null = activeProgram;
  let displayDay: {
    weekIndex: number;
    dayIndex: number;
    dayId: string;
    day: ProgramDay;
    cycle: number;
    lastTrainedDate: string | null;
    isSwapped: boolean;
  } | null = defaultNext
    ? {
        weekIndex: defaultNext.weekIndex,
        dayIndex: defaultNext.dayIndex,
        dayId: defaultNext.dayId,
        day: defaultNext.day,
        cycle: defaultNext.cycle,
        lastTrainedDate: defaultNext.lastTrainedDate,
        isSwapped: false,
      }
    : null;

  if (override) {
    const pickedProg = ownPrograms.find((p) => p.id === override.programId);
    if (pickedProg) {
      for (const w of pickedProg.weeks) {
        const d = w.days.find((x) => x.id === override.dayId);
        if (d) {
          displayProgram = pickedProg;
          displayDay = {
            weekIndex: w.index,
            dayIndex: d.index,
            dayId: d.id,
            day: d,
            cycle: 1,
            lastTrainedDate: lastTrainedDateForDay(mine, pickedProg.id, d.id),
            isSwapped: true,
          };
          break;
        }
      }
    }
  }

  const customMap = new Map((customExercises ?? []).map((e) => [e.id, e]));
  const exerciseOf = (id: string) => byId.get(id) ?? customMap.get(id);
  const exerciseName = (id: string) => {
    const ex = exerciseOf(id);
    if (!ex) return id;
    return ex.name[locale] ?? ex.name['zh-TW'] ?? ex.name.en;
  };
  const exerciseInfo = (id: string) => {
    const ex = exerciseOf(id);
    if (!ex) return undefined;
    return {
      loadType: ex.loadType,
      bodyweightFactor: 'bodyweightFactor' in ex ? ex.bodyweightFactor : undefined,
    };
  };

  const weekSummary = computeWeekCheckStrip({
    sessions: mine,
    today,
    trainee,
    displayUnit: settings.displayUnit,
    exerciseInfo,
  });

  const targets = resolveWeeklyTargets(settings.weeklyMuscleTargets, trainee.weeklyMuscleTargets);
  const muscleReport = weeklyMuscleVolume({
    sessions: mine,
    traineeId: trainee.id,
    weekOffset: 0,
    today,
    targets,
    musclesOf: (id) => {
      const ex = exerciseOf(id);
      return ex ? { primary: ex.primaryMuscles, secondary: ex.secondaryMuscles } : undefined;
    },
  });

  const recent = recentCompletedSessions(mine, 3);
  const todayWeekdayIdx = weekSummary.days.find((d) => d.isToday)?.weekdayIndex ?? 0;
  const weekdayLabel = t(`weekday.${todayWeekdayIdx}` as MessageKey);
  const headerSub = weekSummary.trainedToday
    ? t('today.headerSubDone', {
        date: formatShortDate(today, locale),
        weekday: weekdayLabel,
        n: weekSummary.completedSessions,
      })
    : t('today.headerSub', {
        date: formatShortDate(today, locale),
        weekday: weekdayLabel,
        n: weekSummary.completedSessions + 1,
      });

  async function launchWorkout(program: Program | null, dayId: string | null) {
    if (starting || !trainee) return;
    setStarting(true);
    const autoProgression = await repo.getAutoProgression();
    const draft = startSession(
      {
        trainee,
        date: today,
        now: new Date().toISOString(),
        history: mine,
        settings,
        profiles,
        exercise: (id) => byId.get(id),
        autoProgression,
      },
      program,
      dayId,
    );
    await repo.save('sessions', draft);
    navigate(`/sessions/${draft.id}`);
  }

  function sessionTitle(programId: string | null, dayId: string | null): string {
    if (!programId || !dayId) return t('session.free');
    const p = programs?.find((x) => x.id === programId);
    if (!p) return t('session.free');
    for (const w of p.weeks) {
      const d = w.days.find((x) => x.id === dayId);
      if (d) {
        const pos = positionLabel({ weekIndex: w.index, dayIndex: d.index });
        return d.name ? `${pos} ${d.name}` : pos;
      }
    }
    return p.name;
  }

  const programBadge =
    displayProgram && displayDay
      ? displayDay.cycle > 1
        ? t('today.programCycleWeek', {
            name: displayProgram.name,
            cycle: displayDay.cycle,
            week: displayDay.weekIndex,
          })
        : t('today.programWeek', { name: displayProgram.name, week: displayDay.weekIndex })
      : null;

  const estMin = displayDay
    ? estimateWorkoutMinutes(displayDay.day, settings.defaultRestSec ?? 90)
    : 0;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3.5 px-4 py-4">
      {/* Header */}
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="text-xs text-[var(--muted)]">{headerSub}</p>
          <h2 className="mt-0.5 text-2xl font-bold tracking-tight">{t('today.title')}</h2>
        </div>
        {programBadge && (
          <span className="max-w-full truncate text-xs text-[var(--muted)]">{programBadge}</span>
        )}
      </div>

      {/* 1. Today's workout card */}
      <section
        aria-label={t('session.today')}
        className="flex flex-col gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4"
      >
        {ongoing ? (
          <>
            <div>
              <p className="text-xs text-[var(--muted)]">{t('today.inProgressLabel')}</p>
              <h3 className="mt-0.5 text-xl font-bold">
                {sessionTitle(ongoing.programId, ongoing.dayId)}
              </h3>
              <p className="mt-0.5 text-xs text-[var(--muted)]">
                {formatShortDate(ongoing.date, locale)}
              </p>
            </div>
            <Link
              href={`/sessions/${ongoing.id}`}
              className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-base font-bold text-[var(--on)] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
            >
              {t('today.resumeWorkout')}
            </Link>
          </>
        ) : displayProgram && displayDay ? (
          <>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-[var(--muted)]">
                  {displayDay.isSwapped ? t('today.selectedDayLabel') : t('today.nextDayLabel')}
                </p>
                <h3 className="mt-0.5 truncate text-xl font-bold">
                  {positionLabel({
                    weekIndex: displayDay.weekIndex,
                    dayIndex: displayDay.dayIndex,
                  })}
                  {displayDay.day.name ? ` ${displayDay.day.name}` : ''}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSwapOpen(true)}
                className="inline-flex min-h-11 shrink-0 items-center rounded-lg border border-[var(--line)] px-3 text-xs font-medium text-[var(--muted)] hover:bg-[var(--inset)] hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                {t('today.swapDay')}
              </button>
            </div>

            {displayDay.day.slots.length > 0 && (
              <ul className="flex flex-col gap-1.5 text-sm">
                {displayDay.day.slots.map((slot) => (
                  <li key={slot.id} className="flex items-baseline justify-between gap-3">
                    <span className="min-w-0 truncate text-[var(--text)]">
                      {exerciseName(slot.exerciseId)}
                    </span>
                    <span className="shrink-0 text-xs text-[var(--muted)]">
                      {formatSlotSummary(slot, t)}
                    </span>
                  </li>
                ))}
              </ul>
            )}

            <p className="text-xs text-[var(--muted)]">
              {[
                estMin > 0 ? t('today.estimateMin', { min: estMin }) : null,
                displayDay.lastTrainedDate
                  ? t('today.lastTrained', {
                      date: formatShortDate(displayDay.lastTrainedDate, locale),
                    })
                  : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>

            <Button
              variant="primary"
              disabled={starting}
              onClick={() => void launchWorkout(displayProgram, displayDay.dayId)}
              className="min-h-12 w-full rounded-xl text-base font-bold"
            >
              {t('today.startWorkout')}
            </Button>
          </>
        ) : (
          <>
            <div>
              <h3 className="text-lg font-bold">{t('today.noProgramTitle')}</h3>
              <p className="mt-1 text-sm text-[var(--muted)]">{t('today.noProgramHint')}</p>
            </div>
            <div className="flex flex-col gap-2">
              <Link
                href={`/trainees/${trainee.id}/programs/wizard`}
                className="inline-flex min-h-12 items-center justify-center rounded-xl bg-[var(--accent)] px-4 text-sm font-bold text-[var(--on)] transition-opacity hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
              >
                {t('onboarding.programWizard')}
              </Link>
              <div className="grid grid-cols-2 gap-2">
                <Button onClick={() => setNewProgOpen(true)}>{t('onboarding.programBlank')}</Button>
                <Button disabled={starting} onClick={() => void launchWorkout(null, null)}>
                  {t('session.free')}
                </Button>
              </div>
            </div>
          </>
        )}
      </section>

      {/* 2. This week card (clicks through to Analysis) */}
      <Link
        href={`/trainees/${trainee.id}/analysis`}
        className="flex flex-col gap-2.5 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 transition-colors hover:bg-[var(--inset)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
      >
        <div className="flex items-center justify-between text-sm">
          <span className="font-bold text-[var(--text)]">{t('today.thisWeek')}</span>
          <span className="text-xs text-[var(--muted)]">{t('today.viewAnalysis')}</span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {weekSummary.days.map((d) => (
            <div key={d.date} className="flex flex-col items-center gap-1">
              <span className="text-[11px] text-[var(--muted)]">
                {t(`weekday.${d.weekdayIndex}` as MessageKey)}
              </span>
              <span
                aria-label={`${formatShortDate(d.date, locale)} ${d.done ? '✓' : ''}`}
                className={`flex size-7 items-center justify-center rounded-full text-xs font-bold ${
                  d.done
                    ? 'bg-[var(--accent)] text-[var(--on)]'
                    : d.isToday
                      ? 'border-2 border-[var(--accent)] text-[var(--accent)]'
                      : 'bg-[var(--inset)] text-[var(--muted)]'
                }`}
              >
                {d.done ? '✓' : d.isToday ? t('today.todayMark') : ''}
              </span>
            </div>
          ))}
        </div>
        <p className="text-xs text-[var(--muted)]">
          {t('today.weekSummary', {
            met: muscleReport.metCount,
            total: MUSCLE_GROUPS.length,
            volume: formatNumber(weekSummary.totalVolume, locale, 0),
            unit: weekSummary.unit,
          })}
        </p>
      </Link>

      {/* 3. Recent workouts card */}
      <section
        aria-labelledby="today-recent-heading"
        className="flex flex-col gap-2 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 id="today-recent-heading" className="text-sm font-bold">
            {t('today.recentTitle')}
          </h3>
          <Link
            href={`/trainees/${trainee.id}/progress`}
            className="inline-flex min-h-11 items-center text-xs text-[var(--muted)] hover:text-[var(--text)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
          >
            {t('today.viewProgress')}
          </Link>
        </div>

        {recent.length === 0 ? (
          <p className="text-sm text-[var(--muted)]">{t('today.recentEmpty')}</p>
        ) : (
          <ul className="flex flex-col divide-y divide-[var(--line)]">
            {recent.map((s) => {
              const vol = sessionVolume(s, {
                trainee,
                displayUnit: settings.displayUnit,
                exercise: exerciseInfo,
              });
              return (
                <li key={s.id}>
                  <Link
                    href={`/sessions/${s.id}`}
                    className="flex min-h-11 items-center justify-between gap-3 py-1.5 text-sm hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)]"
                  >
                    <span className="min-w-0 truncate font-medium text-[var(--text)]">
                      {sessionTitle(s.programId, s.dayId)}
                    </span>
                    <span className="shrink-0 text-xs text-[var(--muted)]">
                      {formatShortDate(s.date, locale)}
                      {vol.value > 0
                        ? ` · ${formatNumber(Math.round(vol.value), locale, 0)} ${vol.unit}`
                        : ''}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Swap day dialog */}
      {swapOpen && (
        <Dialog open onOpenChange={setSwapOpen} title={t('today.swapTitle')}>
          <div className="flex max-h-[65dvh] flex-col gap-3 overflow-y-auto">
            {ownPrograms.map((prog) => (
              <div key={prog.id} className="flex flex-col gap-1.5">
                <h4 className="text-xs font-semibold text-[var(--muted)]">{prog.name}</h4>
                <div className="flex flex-col gap-1.5">
                  {prog.weeks.flatMap((w) =>
                    w.days.map((d) => {
                      const pos = positionLabel({ weekIndex: w.index, dayIndex: d.index });
                      const selected = displayProgram?.id === prog.id && displayDay?.dayId === d.id;
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => {
                            setOverride({ programId: prog.id, dayId: d.id });
                            setSwapOpen(false);
                          }}
                          className={`flex min-h-11 items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left text-sm transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] ${
                            selected
                              ? 'border-2 border-[var(--accent)] bg-[var(--inset)] font-semibold'
                              : 'border-[var(--line)] bg-[var(--surface)] hover:bg-[var(--inset)]'
                          }`}
                        >
                          <span className="truncate">
                            {pos}
                            {d.name ? ` ${d.name}` : ''}
                          </span>
                          <span className="shrink-0 text-xs text-[var(--muted)]">
                            {t('wizard.preview.dayCount', { n: d.slots.length })}
                          </span>
                        </button>
                      );
                    }),
                  )}
                </div>
              </div>
            ))}
            <Button
              disabled={starting}
              onClick={() => {
                setSwapOpen(false);
                void launchWorkout(null, null);
              }}
            >
              {t('session.free')}
            </Button>
          </div>
        </Dialog>
      )}

      {newProgOpen && (
        <NewProgramDialog open onOpenChange={setNewProgOpen} traineeId={trainee.id} />
      )}
    </div>
  );
}
