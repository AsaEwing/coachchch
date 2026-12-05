// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Real-time session training volume calculation (never persisted; §5.4, §7.5).
import { bodyweightKgFor } from './e1rm';
import type { LoadType } from './schema/exercise';
import type { LoggedSet, Session } from './schema/session';
import type { Trainee } from './schema/trainee';
import { fromKg, toKg, type WeightUnit } from './units';

export interface VolumeExerciseInfo {
  loadType: LoadType;
  bodyweightFactor?: number;
}

export interface SetVolumeResult {
  kg: number;
  missingBodyweight: boolean;
}

/**
 * Volume (kg) of a single logged set:
 * - Warm-up, incomplete, time and distance sets contribute 0.
 * - `load`: weight × reps.
 * - `bodyweight`: bodyweight × factor × reps (default factor 1.0).
 * - `bw_plus`: (bodyweight × factor + extra) × reps.
 * - `assisted`: max(0, bodyweight × factor − assist) × reps.
 */
export function setVolumeKg(
  set: LoggedSet,
  ctx: { loadType: LoadType; bodyweightKg: number | null; bodyweightFactor?: number },
): SetVolumeResult {
  if (!set.completed || set.type === 'warmup') return { kg: 0, missingBodyweight: false };
  if (ctx.loadType === 'time' || ctx.loadType === 'distance') {
    return { kg: 0, missingBodyweight: false };
  }
  const reps = set.actual.reps;
  if (reps === null || reps <= 0) return { kg: 0, missingBodyweight: false };

  const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

  if (ctx.loadType === 'load') {
    return {
      kg: set.actual.load ? round6(toKg(set.actual.load) * reps) : 0,
      missingBodyweight: false,
    };
  }

  if (ctx.bodyweightKg === null) return { kg: 0, missingBodyweight: true };
  const factor = ctx.bodyweightFactor ?? 1;
  const baseKg = ctx.bodyweightKg * factor;
  const extraKg = set.actual.load ? toKg(set.actual.load) : 0;

  if (ctx.loadType === 'bodyweight') return { kg: round6(baseKg * reps), missingBodyweight: false };
  if (ctx.loadType === 'bw_plus')
    return { kg: round6((baseKg + extraKg) * reps), missingBodyweight: false };
  return { kg: round6(Math.max(0, baseKg - extraKg) * reps), missingBodyweight: false };
}

export interface SessionVolumeResult {
  /** Total volume converted in memory to `displayUnit` (stored weights are never altered). */
  value: number;
  unit: WeightUnit;
  /** True when at least one completed bodyweight-based working set was skipped due to missing bodyweight. */
  missingBodyweightForBw: boolean;
}

/** Compute live total working volume for a session in the requested display unit. */
export function sessionVolume(
  session: Pick<Session, 'bodyweight' | 'date' | 'entries'>,
  ctx: {
    trainee: Pick<Trainee, 'bodyMetrics'>;
    displayUnit: WeightUnit;
    exercise: (exerciseId: string) => VolumeExerciseInfo | undefined;
  },
): SessionVolumeResult {
  const bodyweightKg = bodyweightKgFor(session, ctx.trainee);
  let totalKg = 0;
  let missingBodyweightForBw = false;

  for (const entry of session.entries) {
    const info = ctx.exercise(entry.exerciseId);
    const loadType = info?.loadType ?? 'load';
    const bodyweightFactor = info?.bodyweightFactor;
    for (const set of entry.sets) {
      const res = setVolumeKg(set, { loadType, bodyweightKg, bodyweightFactor });
      totalKg += res.kg;
      if (res.missingBodyweight) missingBodyweightForBw = true;
    }
  }

  return {
    value: Math.round(fromKg(totalKg, ctx.displayUnit)),
    unit: ctx.displayUnit,
    missingBodyweightForBw,
  };
}
