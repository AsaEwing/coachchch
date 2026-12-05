// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { addDays } from './dates';
import type { LoadType } from './schema/exercise';
import type { LoggedSet, Session } from './schema/session';
import type { Settings } from './schema/settings';
import type { Trainee } from './schema/trainee';
import { toKg } from './units';

/** Above this many effective reps an estimate is shown as low confidence (§7.2). */
export const LOW_CONFIDENCE_REPS = 12;
/** Window for the "current" estimated 1RM (§7.2). */
export const CURRENT_E1RM_WINDOW_DAYS = 42;

export type Formula = Settings['e1rmFormula'] | 'average';

export interface E1rmOptions {
  formula: Formula;
  useRpe: boolean;
}

export interface Estimate {
  kg: number;
  effectiveReps: number;
  lowConfidence: boolean;
}

export function epley(weight: number, reps: number): number {
  return reps === 1 ? weight : weight * (1 + reps / 30);
}

/** Only meaningful for reps <= LOW_CONFIDENCE_REPS; callers fall back to Epley above that. */
export function brzycki(weight: number, reps: number): number {
  return (weight * 36) / (37 - reps);
}

/** r' = r + RIR where RIR = 10 − RPE (§7.1). */
export function effectiveReps(reps: number, rpe: number | null, useRpe: boolean): number {
  return useRpe && rpe !== null ? reps + (10 - rpe) : reps;
}

export function estimate1rm(
  weightKg: number,
  reps: number,
  rpe: number | null,
  options: E1rmOptions,
): Estimate | null {
  if (reps < 1 || weightKg <= 0) return null;
  const r = effectiveReps(reps, rpe, options.useRpe);
  const lowConfidence = r > LOW_CONFIDENCE_REPS;
  const e = epley(weightKg, r);
  const b = lowConfidence ? e : brzycki(weightKg, r);
  const kg = options.formula === 'epley' ? e : options.formula === 'brzycki' ? b : (e + b) / 2;
  return { kg, effectiveReps: r, lowConfidence };
}

/** Bodyweight for a session: the session's own value, else the latest metric on or before its date. */
export function bodyweightKgFor(
  session: Pick<Session, 'bodyweight' | 'date'>,
  trainee: Pick<Trainee, 'bodyMetrics'>,
): number | null {
  if (session.bodyweight) return toKg(session.bodyweight);
  let best: { date: string; kg: number } | null = null;
  for (const m of trainee.bodyMetrics) {
    if (!m.bodyweight || m.date > session.date) continue;
    if (!best || m.date > best.date) best = { date: m.date, kg: toKg(m.bodyweight) };
  }
  return best?.kg ?? null;
}

export interface SetContext {
  loadType: LoadType;
  bodyweightKg: number | null;
}

/** e1RM of one logged set, or null when the set does not qualify (§7.2 rule 1). */
export function setE1rm(set: LoggedSet, ctx: SetContext, options: E1rmOptions): Estimate | null {
  if (!set.completed || set.type === 'warmup' || set.actual.reps === null) return null;
  let kg: number;
  if (ctx.loadType === 'load') {
    if (!set.actual.load) return null;
    kg = toKg(set.actual.load);
  } else if (ctx.loadType === 'bw_plus') {
    if (ctx.bodyweightKg === null) return null;
    kg = ctx.bodyweightKg + (set.actual.load ? toKg(set.actual.load) : 0);
  } else {
    return null;
  }
  const rpe =
    set.actual.rpe ??
    (set.actual.rir != null ? Math.max(1, Math.min(10, 10 - set.actual.rir)) : null);
  return estimate1rm(kg, set.actual.reps, rpe, options);
}

/** Highest qualifying e1RM for an exercise within one session (§7.2 rule 3). */
export function sessionE1rm(
  session: Session,
  exerciseId: string,
  ctx: { loadType: LoadType; trainee: Trainee },
  options: E1rmOptions,
): Estimate | null {
  if (session.deletedAt) return null;
  const setCtx: SetContext = {
    loadType: ctx.loadType,
    bodyweightKg: ctx.loadType === 'bw_plus' ? bodyweightKgFor(session, ctx.trainee) : null,
  };
  let best: Estimate | null = null;
  for (const entry of session.entries) {
    if (entry.exerciseId !== exerciseId) continue;
    for (const set of entry.sets) {
      const e = setE1rm(set, setCtx, options);
      if (e && (!best || e.kg > best.kg)) best = e;
    }
  }
  return best;
}

export type CurrentE1rm =
  | { source: 'manual'; kg: number; date: string }
  | { source: 'estimated'; kg: number; date: string; sessionId: string; lowConfidence: boolean };

/**
 * The trainee's current 1RM used for %1RM (§7.2 rule 4): a valid manual 1RM
 * first, else the best session e1RM in the last 6 weeks, else null.
 */
export function currentE1rm(args: {
  trainee: Trainee;
  exerciseId: string;
  loadType: LoadType;
  sessions: readonly Session[];
  asOf: string;
  options: E1rmOptions;
}): CurrentE1rm | null {
  const { trainee, exerciseId, asOf } = args;
  let manual: CurrentE1rm | null = null;
  for (const m of trainee.manual1RM) {
    if (m.exerciseId !== exerciseId || m.date > asOf) continue;
    if (m.validUntil && m.validUntil < asOf) continue;
    if (!manual || m.date > manual.date)
      manual = { source: 'manual', kg: toKg(m.load), date: m.date };
  }
  if (manual) return manual;

  const from = addDays(asOf, -CURRENT_E1RM_WINDOW_DAYS);
  let best: CurrentE1rm | null = null;
  for (const s of args.sessions) {
    if (s.traineeId !== trainee.id || s.date <= from || s.date > asOf) continue;
    const e = sessionE1rm(s, exerciseId, { loadType: args.loadType, trainee }, args.options);
    if (e && (!best || e.kg > best.kg)) {
      best = {
        source: 'estimated',
        kg: e.kg,
        date: s.date,
        sessionId: s.id,
        lowConfidence: e.lowConfidence,
      };
    }
  }
  return best;
}
