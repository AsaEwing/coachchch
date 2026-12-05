// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Pure domain helpers for Solo mode "Today" home screen (M13). Never depends on React or Dexie.
import { addDays } from './dates';
import { weekStart } from './progress';
import type { Program, ProgramDay } from './schema/program';
import type { Session } from './schema/session';
import type { Trainee } from './schema/trainee';
import type { WeightUnit } from './units';
import { sessionVolume, type VolumeExerciseInfo } from './volume';

export interface NextWorkoutDay {
  weekIndex: number;
  dayIndex: number;
  weekId: string;
  dayId: string;
  day: ProgramDay;
  /** 1-based cycle count (increments when wrapping back to W1D1 after completing all days). */
  cycle: number;
  /** True when the last completed session was the final day of the program and we wrapped to day 1. */
  wrapped: boolean;
  /** Date (YYYY-MM-DD) this specific day was last completed, or null if never. */
  lastTrainedDate: string | null;
}

export interface WeekDayCheck {
  date: string;
  /** 0 = Monday .. 6 = Sunday. */
  weekdayIndex: number;
  done: boolean;
  isToday: boolean;
}

export interface WeekCheckSummary {
  weekStart: string;
  weekEnd: string;
  days: WeekDayCheck[];
  completedSessions: number;
  trainedToday: boolean;
  totalVolume: number;
  unit: WeightUnit;
}

function compareSessionRecencyDesc(a: Session, b: Session): number {
  const byDate = b.date.localeCompare(a.date);
  if (byDate !== 0) return byDate;
  const aTime = a.endedAt ?? a.startedAt ?? a.createdAt;
  const bTime = b.endedAt ?? b.startedAt ?? b.createdAt;
  const byTime = bTime.localeCompare(aTime);
  if (byTime !== 0) return byTime;
  return b.id.localeCompare(a.id);
}

/**
 * Resolves the active "self" trainee for solo mode:
 * 1. Stored device preference `preferredId` if still live (not deleted).
 * 2. First non-archived live trainee.
 * 3. First live trainee (even if archived), or null if none exist.
 */
export function resolveSoloTrainee<T extends Pick<Trainee, 'id' | 'archived' | 'deletedAt'>>(
  trainees: readonly T[],
  preferredId?: string | null,
): T | null {
  const live = trainees.filter((t) => !t.deletedAt);
  if (live.length === 0) return null;
  if (preferredId) {
    const match = live.find((t) => t.id === preferredId);
    if (match) return match;
  }
  return live.find((t) => !t.archived) ?? live[0]!;
}

/**
 * Resolves the active program for a trainee without being misled by editing old programs:
 * 1. The program referenced by the most recent live session (any status).
 * 2. If no live session references any candidate program, the most recently created program.
 */
export function resolveActiveProgram(
  programs: readonly Program[],
  sessions: readonly Session[],
): Program | null {
  const candidates = programs.filter((p) => !p.deletedAt && !p.isTemplate);
  if (candidates.length === 0) return null;

  const byId = new Map(candidates.map((p) => [p.id, p]));
  const matchingSessions = sessions
    .filter((s) => !s.deletedAt && s.programId !== null && byId.has(s.programId))
    .sort(compareSessionRecencyDesc);

  if (matchingSessions.length > 0) {
    return byId.get(matchingSessions[0]!.programId!)!;
  }

  return [...candidates].sort((a, b) => {
    const byCreated = b.createdAt.localeCompare(a.createdAt);
    return byCreated !== 0 ? byCreated : b.id.localeCompare(a.id);
  })[0]!;
}

/** Date (YYYY-MM-DD) a given program day was last completed, or null if never completed. */
export function lastTrainedDateForDay(
  sessions: readonly Session[],
  programId: string,
  dayId: string,
): string | null {
  const matching = sessions
    .filter(
      (s) =>
        !s.deletedAt && s.status === 'completed' && s.programId === programId && s.dayId === dayId,
    )
    .sort(compareSessionRecencyDesc);
  return matching[0]?.date ?? null;
}

/**
 * Computes the next workout day for the active program (M13 §B1):
 * - No completed sessions for this program → Day 1 (W1D1).
 * - Otherwise → the day immediately following the most recently completed session's day.
 * - After the final day of the program → wraps back to W1D1 and increments `cycle`.
 */
export function resolveNextWorkoutDay(
  program: Program,
  sessions: readonly Session[],
): NextWorkoutDay | null {
  const flat = program.weeks.flatMap((w) =>
    w.days.map((d) => ({
      weekIndex: w.index,
      dayIndex: d.index,
      weekId: w.id,
      dayId: d.id,
      day: d,
    })),
  );
  if (flat.length === 0) return null;

  const completed = sessions
    .filter((s) => !s.deletedAt && s.programId === program.id && s.status === 'completed')
    .sort(compareSessionRecencyDesc);

  if (completed.length === 0) {
    return { ...flat[0]!, cycle: 1, wrapped: false, lastTrainedDate: null };
  }

  const latest = completed[0]!;
  const lastIdx = flat.findIndex((x) => x.dayId === latest.dayId);
  const nextIdx = lastIdx === -1 ? 0 : (lastIdx + 1) % flat.length;
  const wrapped = lastIdx === flat.length - 1;
  const cycle = Math.floor(completed.length / flat.length) + 1;
  const target = flat[nextIdx]!;

  return {
    ...target,
    cycle,
    wrapped,
    lastTrainedDate: lastTrainedDateForDay(completed, program.id, target.dayId),
  };
}

/** Rough workout duration estimate in minutes, rounded to nearest 5 min (min 5 min if non-empty). */
export function estimateWorkoutMinutes(day: ProgramDay, defaultRestSec: number = 90): number {
  if (day.slots.length === 0) return 0;
  let totalSec = 0;
  for (const slot of day.slots) {
    totalSec += 60; // setup / transition per exercise
    for (const set of slot.sets) {
      const workSec = set.target.durationSec ?? 45;
      const restSec = set.target.restSec ?? defaultRestSec;
      totalSec += workSec + restSec;
    }
  }
  return Math.max(5, Math.round(totalSec / 60 / 5) * 5);
}

/** Monday–Sunday check strip + weekly completed workout count and total volume. */
export function computeWeekCheckStrip(args: {
  sessions: readonly Session[];
  today: string;
  trainee: Trainee;
  displayUnit: WeightUnit;
  exerciseInfo: (exerciseId: string) => VolumeExerciseInfo | undefined;
}): WeekCheckSummary {
  const start = weekStart(args.today);
  const end = addDays(start, 6);
  const weekCompleted = args.sessions.filter(
    (s) => !s.deletedAt && s.status === 'completed' && s.date >= start && s.date <= end,
  );
  const doneDates = new Set(weekCompleted.map((s) => s.date));

  const days: WeekDayCheck[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(start, i);
    return {
      date,
      weekdayIndex: i,
      done: doneDates.has(date),
      isToday: date === args.today,
    };
  });

  let totalVolume = 0;
  for (const s of weekCompleted) {
    totalVolume += sessionVolume(s, {
      trainee: args.trainee,
      displayUnit: args.displayUnit,
      exercise: args.exerciseInfo,
    }).value;
  }

  return {
    weekStart: start,
    weekEnd: end,
    days,
    completedSessions: weekCompleted.length,
    trainedToday: doneDates.has(args.today),
    totalVolume: Math.round(totalVolume),
    unit: args.displayUnit,
  };
}

/** Most recent completed live sessions, newest first. */
export function recentCompletedSessions(
  sessions: readonly Session[],
  limit: number = 3,
): Session[] {
  return sessions
    .filter((s) => !s.deletedAt && s.status === 'completed')
    .sort(compareSessionRecencyDesc)
    .slice(0, limit);
}
