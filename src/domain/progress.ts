// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Progress and statistics (§5.5). Everything is derived from logged sessions;
// nothing here is stored (core rule 4).
import { addDays } from './dates';
import {
  bodyweightKgFor,
  brzycki,
  effectiveReps,
  epley,
  LOW_CONFIDENCE_REPS,
  setE1rm,
  type E1rmOptions,
} from './e1rm';
import type { ProgramDraft } from './program-ops';
import type { LoadType } from './schema/exercise';
import type { LoggedSet, Session } from './schema/session';
import type { Trainee } from './schema/trainee';
import { toKg } from './units';

const EPS = 1e-9;
const counts = (s: Session) => !s.deletedAt && s.status !== 'skipped' && s.status !== 'planned';
const working = (set: LoggedSet) => set.completed && set.type !== 'warmup';

export interface TrendPoint {
  date: string;
  sessionId: string;
  /** Best qualifying e1RM in this session, in kg (§7.2 rule 3). */
  e1rmKg: number | null;
  lowConfidence: boolean;
  /** Heaviest completed working load, in kg (added load for bw_plus, assistance for assisted). */
  bestLoadKg: number | null;
  /** Σ load × reps over completed working sets, in kg; bw_plus includes bodyweight. */
  volumeKg: number;
  /** New best e1RM compared with every earlier point (never the first point). */
  isPr: boolean;
}

/** One point per session that has completed working sets of the exercise (§5.5 PR-1). */
export function exerciseHistory(
  sessions: readonly Session[],
  trainee: Trainee,
  exerciseId: string,
  loadType: LoadType,
  options: E1rmOptions,
): TrendPoint[] {
  const ordered = sessions
    .filter((s) => counts(s) && s.traineeId === trainee.id)
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const points: TrendPoint[] = [];
  let best = -Infinity;
  for (const session of ordered) {
    const bodyweightKg = loadType === 'bw_plus' ? bodyweightKgFor(session, trainee) : null;
    let e1rm: { kg: number; lowConfidence: boolean } | null = null;
    let bestLoadKg: number | null = null;
    let volumeKg = 0;
    let any = false;
    for (const entry of session.entries) {
      if (entry.exerciseId !== exerciseId) continue;
      for (const set of entry.sets) {
        if (!working(set)) continue;
        any = true;
        const e = setE1rm(set, { loadType, bodyweightKg }, options);
        if (e && (!e1rm || e.kg > e1rm.kg)) e1rm = e;
        const loadKg = set.actual.load ? toKg(set.actual.load) : null;
        if (loadKg !== null && (bestLoadKg === null || loadKg > bestLoadKg)) bestLoadKg = loadKg;
        const perRep = loadType === 'bw_plus' ? (bodyweightKg ?? 0) + (loadKg ?? 0) : (loadKg ?? 0);
        volumeKg += perRep * (set.actual.reps ?? 0);
      }
    }
    if (!any) continue;
    const isPr = e1rm !== null && points.length > 0 && e1rm.kg > best + EPS;
    if (e1rm && e1rm.kg > best) best = e1rm.kg;
    points.push({
      date: session.date,
      sessionId: session.id,
      e1rmKg: e1rm?.kg ?? null,
      lowConfidence: e1rm?.lowConfidence ?? false,
      bestLoadKg,
      volumeKg,
      isPr,
    });
  }
  return points;
}

export interface TrainedExercise {
  exerciseId: string;
  lastDate: string;
  sessions: number;
}

/** Exercises with completed working sets, most recently trained first. */
export function trainedExercises(
  sessions: readonly Session[],
  traineeId: string,
): TrainedExercise[] {
  const map = new Map<string, TrainedExercise>();
  for (const s of sessions) {
    if (!counts(s) || s.traineeId !== traineeId) continue;
    const seen = new Set<string>();
    for (const entry of s.entries) {
      if (seen.has(entry.exerciseId) || !entry.sets.some(working)) continue;
      seen.add(entry.exerciseId);
      const prev = map.get(entry.exerciseId);
      map.set(entry.exerciseId, {
        exerciseId: entry.exerciseId,
        lastDate: prev && prev.lastDate > s.date ? prev.lastDate : s.date,
        sessions: (prev?.sessions ?? 0) + 1,
      });
    }
  }
  return [...map.values()].sort(
    (a, b) => b.lastDate.localeCompare(a.lastDate) || a.exerciseId.localeCompare(b.exerciseId),
  );
}

export interface Completion {
  /** Training days with a completed or skipped session. */
  daysDone: number;
  daysTotal: number;
  /** Sets that came from the program (have a plannedSetId). */
  setsPlanned: number;
  setsCompleted: number;
  /** Planned sets with a rep or load target. */
  setsWithTarget: number;
  /** …of which were completed and reached the target reps and load. */
  setsMet: number;
}

/** True when a completed set reached its target reps (lower bound) and target load. */
export function metTarget(set: LoggedSet): boolean {
  const target = set.target;
  if (!set.completed || !target) return false;
  if (target.reps !== null && (set.actual.reps ?? 0) < target.reps) return false;
  if (target.load && (!set.actual.load || toKg(set.actual.load) < toKg(target.load) - EPS))
    return false;
  return true;
}

const hasTarget = (set: LoggedSet) =>
  !!set.target && (set.target.reps !== null || !!set.target.load);

/** Program completion and plan-vs-actual rates (§5.5 PR-2). */
export function programCompletion(program: ProgramDraft, sessions: readonly Session[]): Completion {
  const dayIds = new Set(program.weeks.flatMap((w) => w.days.map((d) => d.id)));
  const done = new Set<string>();
  const result: Completion = {
    daysDone: 0,
    daysTotal: dayIds.size,
    setsPlanned: 0,
    setsCompleted: 0,
    setsWithTarget: 0,
    setsMet: 0,
  };
  for (const s of sessions) {
    if (s.deletedAt || s.programId !== program.id || !s.dayId || !dayIds.has(s.dayId)) continue;
    if (s.status === 'completed' || s.status === 'skipped') done.add(s.dayId);
    if (!counts(s)) continue;
    for (const entry of s.entries) {
      for (const set of entry.sets) {
        if (!set.plannedSetId) continue;
        result.setsPlanned += 1;
        if (set.completed) result.setsCompleted += 1;
        if (hasTarget(set)) {
          result.setsWithTarget += 1;
          if (metTarget(set)) result.setsMet += 1;
        }
      }
    }
  }
  result.daysDone = done.size;
  return result;
}

/** Ratio as a whole percentage, or null when there is nothing to divide by. */
export const percent = (part: number, whole: number): number | null =>
  whole === 0 ? null : Math.round((part / whole) * 100);

/** Monday (ISO week start) of the week containing the date. */
export function weekStart(date: string): string {
  const day = new Date(`${date}T00:00:00Z`).getUTCDay();
  return addDays(date, -((day + 6) % 7));
}

export interface MuscleWeeks {
  /** Week starts (Mondays), oldest first. */
  weeks: string[];
  /** muscle → completed working sets per week, aligned with `weeks`. */
  rows: Map<string, number[]>;
}

/**
 * Completed working sets per primary muscle per week, for the `count` weeks
 * ending with the week of `asOf` (§5.5 PR-4).
 */
export function weeklyMuscleSets(
  sessions: readonly Session[],
  traineeId: string,
  muscleOf: (exerciseId: string) => readonly string[],
  asOf: string,
  count = 8,
): MuscleWeeks {
  const last = weekStart(asOf);
  const weeks = Array.from({ length: count }, (_, i) => addDays(last, (i - count + 1) * 7));
  const index = new Map(weeks.map((w, i) => [w, i]));
  const rows = new Map<string, number[]>();
  for (const s of sessions) {
    if (!counts(s) || s.traineeId !== traineeId) continue;
    const i = index.get(weekStart(s.date));
    if (i === undefined) continue;
    for (const entry of s.entries) {
      const n = entry.sets.filter(working).length;
      if (n === 0) continue;
      for (const muscle of muscleOf(entry.exerciseId)) {
        const row = rows.get(muscle) ?? new Array<number>(count).fill(0);
        row[i]! += n;
        rows.set(muscle, row);
      }
    }
  }
  return { weeks, rows };
}

export interface CalculatorResult {
  epley: number;
  /** Null above 12 effective reps, where Brzycki is not used (§7.1). */
  brzycki: number | null;
  average: number;
  effectiveReps: number;
  lowConfidence: boolean;
}

/** 1RM calculator (§7.3): both formulas and their average, in the input's unit. */
export function calculate1rm(
  weight: number,
  reps: number,
  rpe: number | null,
): CalculatorResult | null {
  if (!(weight > 0) || !(reps >= 1)) return null;
  const r = effectiveReps(reps, rpe, true);
  const lowConfidence = r > LOW_CONFIDENCE_REPS;
  const e = epley(weight, r);
  // Brzycki is only defined up to 12 reps (§7.1).
  const b = lowConfidence ? null : brzycki(weight, r);
  return {
    epley: e,
    brzycki: b,
    average: b === null ? e : (e + b) / 2,
    effectiveReps: r,
    lowConfidence,
  };
}

/** 50 %–100 % in 5 % steps (§7.3). */
export function pctTable(oneRm: number): { pct: number; value: number }[] {
  return Array.from({ length: 11 }, (_, i) => {
    const pct = 50 + i * 5;
    return { pct, value: (oneRm * pct) / 100 };
  });
}
