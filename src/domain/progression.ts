// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Double-progression auto-suggestion rules (M14). Pure domain logic: no React or Dexie.
import { availableWeights, resolveProfileId, traineeOverrideFor } from './equipment';
import type { EquipmentProfile } from './schema/equipment';
import type { PlannedSet } from './schema/program';
import type { LoggedSet, Session, SessionEntry } from './schema/session';
import type { Trainee } from './schema/trainee';
import { fromKg, toKg, type Weight, type WeightUnit } from './units';

export type ProgressionKind = 'increase-load' | 'increase-reps' | 'warn-below-min';

export type ProgressionFallbackReason = 'no-equipment' | 'max-weight';

export type ProgressionReasonKey =
  | 'progression.reason.increaseLoad'
  | 'progression.reason.increaseReps'
  | 'progression.reason.warnBelowMin'
  | 'progression.reason.noEquipment'
  | 'progression.reason.maxWeight';

export interface ProgressionSuggestion {
  kind: ProgressionKind;
  fallbackReason?: ProgressionFallbackReason;
  /** Suggested load (preserves equipment profile / previous unit). */
  load: Weight;
  /** Suggested reps for each eligible planned working set, in slot order. */
  reps: number[];
  /** PlannedSet IDs that this suggestion applies to (eligible working sets only). */
  eligiblePlannedSetIds: string[];
  /** Previous session's load (original { value, unit }) for one-tap revert. */
  previousLoad: Weight;
  /** Previous session's reps aligned to each eligible planned working set (null when missing). */
  previousReps: (number | null)[];
  /** Display-unit weight increment for the ↑ +X badge (non-null only for increase-load). */
  deltaDisplay: { value: number; unit: WeightUnit } | null;
  /** i18n message key for the explanation popover (no hardcoded copy in domain). */
  reasonKey: ProgressionReasonKey;
  /** Interpolation values for `reasonKey`. */
  reasonParams: Record<string, string | number>;
}

export interface ProgressionInput {
  plannedSets: readonly PlannedSet[];
  history: readonly Session[];
  trainee: Trainee;
  exerciseId: string;
  before: string;
  excludeSessionId?: string;
  exerciseDefaultProfileId?: string | null;
  slotProfileId?: string | null;
  profiles: readonly EquipmentProfile[];
  displayUnit: WeightUnit;
}

interface SessionWorkingSnapshot {
  session: Session;
  allWorking: LoggedSet[];
  completedWorking: LoggedSet[];
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);
const round2 = (n: number) => Math.round(n * 100) / 100;

/** True when a planned set qualifies for double-progression suggestions. */
export function isEligiblePlannedSet(set: PlannedSet): boolean {
  if (set.type !== 'working') return false;
  const { target } = set;
  if (target.reps === null || target.load === null) return false;
  if (target.pct1RM !== null) return false;
  if (target.durationSec != null || target.distance != null) return false;
  return true;
}

function recentWorkingSessions(
  history: readonly Session[],
  traineeId: string,
  exerciseId: string,
  options: { before: string; excludeSessionId?: string },
): SessionWorkingSnapshot[] {
  const matches: SessionWorkingSnapshot[] = [];
  for (const s of history) {
    if (s.deletedAt || s.traineeId !== traineeId || s.id === options.excludeSessionId) continue;
    if (s.date > options.before) continue;
    const allWorking = s.entries
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => e.sets)
      .filter((x) => x.type === 'working');
    const completedWorking = allWorking.filter((x) => x.completed);
    if (completedWorking.length === 0) continue;
    matches.push({ session: s, allWorking, completedWorking });
  }
  matches.sort(
    (a, b) =>
      b.session.date.localeCompare(a.session.date) ||
      (b.session.startedAt ?? '').localeCompare(a.session.startedAt ?? ''),
  );
  return matches.slice(0, 2);
}

function hasAnySetBelowMin(
  completedWorking: readonly LoggedSet[],
  eligiblePlanned: readonly PlannedSet[],
): boolean {
  return completedWorking.some((s, i) => {
    const target = eligiblePlanned[Math.min(i, eligiblePlanned.length - 1)]!.target.reps!;
    return s.actual.reps !== null && s.actual.reps < target.min;
  });
}

function heaviestWeight(weights: readonly Weight[]): Weight {
  let best = weights[0]!;
  let bestKg = toKg(best);
  for (let i = 1; i < weights.length; i++) {
    const w = weights[i]!;
    const kg = toKg(w);
    if (kg > bestKg + 1e-9) {
      best = w;
      bestKg = kg;
    }
  }
  return best;
}

/**
 * Computes a double-progression suggestion for a planned slot from prior sessions (M14).
 * Returns `null` when no planned working set qualifies or no prior working-set record exists.
 */
export function suggestProgression(input: ProgressionInput): ProgressionSuggestion | null {
  const eligible = input.plannedSets.filter(isEligiblePlannedSet);
  if (eligible.length === 0) return null;

  const recent = recentWorkingSessions(input.history, input.trainee.id, input.exerciseId, {
    before: input.before,
    excludeSessionId: input.excludeSessionId,
  });
  if (recent.length === 0) return null;

  const latest = recent[0]!;
  const loadedSets = latest.completedWorking.filter((s) => s.actual.load !== null);
  if (loadedSets.length === 0) return null;

  const previousLoad: Weight = { ...loadedSets[0]!.actual.load! };
  const heaviestLastLoad = heaviestWeight(loadedSets.map((s) => s.actual.load!));
  const eligibleIds = eligible.map((p) => p.id);
  const previousReps = eligible.map((_, i) => latest.completedWorking[i]?.actual.reps ?? null);

  const firstRange = eligible[0]!.target.reps!;
  const minReps = firstRange.min;
  const maxReps = firstRange.max;

  // Rule 3 (takes precedence over Rule 2): two consecutive recent sessions have any working set < min
  if (
    recent.length >= 2 &&
    hasAnySetBelowMin(latest.completedWorking, eligible) &&
    hasAnySetBelowMin(recent[1]!.completedWorking, eligible)
  ) {
    const maintainedReps = eligible.map((p, i) => previousReps[i] ?? p.target.reps!.min);
    return {
      kind: 'warn-below-min',
      load: { ...previousLoad },
      reps: maintainedReps,
      eligiblePlannedSetIds: eligibleIds,
      previousLoad,
      previousReps,
      deltaDisplay: null,
      reasonKey: 'progression.reason.warnBelowMin',
      reasonParams: { minReps },
    };
  }

  // Rule 1: every working set last time completed, reps >= max, and load >= planned load
  const allWorkingCompleted = latest.allWorking.length === latest.completedWorking.length;
  const enoughSets = latest.completedWorking.length >= eligible.length;
  const allHitCap =
    allWorkingCompleted &&
    enoughSets &&
    latest.completedWorking.every((s, i) => {
      const planned = eligible[Math.min(i, eligible.length - 1)]!;
      const repCap = planned.target.reps!.max;
      const plannedLoad = planned.target.load!;
      return (
        s.actual.reps !== null &&
        s.actual.reps >= repCap &&
        s.actual.load !== null &&
        toKg(s.actual.load) >= toKg(plannedLoad) - 1e-9
      );
    });

  if (allHitCap) {
    const profileId = resolveProfileId({
      exerciseDefault: input.exerciseDefaultProfileId,
      traineeOverride: traineeOverrideFor(input.trainee, input.exerciseId),
      slotOverride: input.slotProfileId,
    });
    const profile = input.profiles.find((p) => p.id === profileId) ?? null;

    if (!profile) {
      return {
        kind: 'increase-reps',
        fallbackReason: 'no-equipment',
        load: { ...previousLoad },
        reps: eligible.map((p) => p.target.reps!.max),
        eligiblePlannedSetIds: eligibleIds,
        previousLoad,
        previousReps,
        deltaDisplay: null,
        reasonKey: 'progression.reason.noEquipment',
        reasonParams: {
          sets: eligible.length,
          maxReps,
          load: fmt(previousLoad.value),
          unit: previousLoad.unit,
        },
      };
    }

    const weights = availableWeights(profile);
    const inProfileUnit =
      heaviestLastLoad.unit === profile.unit
        ? heaviestLastLoad.value
        : fromKg(toKg(heaviestLastLoad), profile.unit);
    const nextVal = weights.find((w) => w > inProfileUnit + 1e-9);

    if (nextVal === undefined) {
      return {
        kind: 'increase-reps',
        fallbackReason: 'max-weight',
        load: { ...previousLoad },
        reps: eligible.map((p) => p.target.reps!.max),
        eligiblePlannedSetIds: eligibleIds,
        previousLoad,
        previousReps,
        deltaDisplay: null,
        reasonKey: 'progression.reason.maxWeight',
        reasonParams: {
          sets: eligible.length,
          maxReps,
          load: fmt(previousLoad.value),
          unit: previousLoad.unit,
          profileName: profile.name,
        },
      };
    }

    const nextLoad: Weight = { value: nextVal, unit: profile.unit };
    const deltaVal =
      nextLoad.unit === previousLoad.unit && nextLoad.unit === input.displayUnit
        ? round2(nextLoad.value - previousLoad.value)
        : round2(fromKg(toKg(nextLoad) - toKg(previousLoad), input.displayUnit));

    return {
      kind: 'increase-load',
      load: nextLoad,
      reps: eligible.map((p) => p.target.reps!.min),
      eligiblePlannedSetIds: eligibleIds,
      previousLoad,
      previousReps,
      deltaDisplay: { value: deltaVal, unit: input.displayUnit },
      reasonKey: 'progression.reason.increaseLoad',
      reasonParams: {
        sets: eligible.length,
        maxReps,
        nextLoad: fmt(nextLoad.value),
        nextUnit: nextLoad.unit,
        minReps,
        profileName: profile.name,
      },
    };
  }

  // Rule 2: increase reps by +1 per set (clamped to [min, max]); fill missing sets with min
  const reps = eligible.map((p, i) => {
    const range = p.target.reps!;
    const prev = previousReps[i] ?? null;
    if (prev === null) return range.min;
    return Math.max(range.min, Math.min(prev + 1, range.max));
  });

  return {
    kind: 'increase-reps',
    load: { ...previousLoad },
    reps,
    eligiblePlannedSetIds: eligibleIds,
    previousLoad,
    previousReps,
    deltaDisplay: null,
    reasonKey: 'progression.reason.increaseReps',
    reasonParams: {
      maxReps,
      load: fmt(previousLoad.value),
      unit: previousLoad.unit,
      repsSummary: reps.join(' / '),
    },
  };
}

/**
 * Applies or reverts a progression suggestion on an in-progress entry.
 * Only modifies uncompleted eligible working sets; completed sets and non-eligible sets stay untouched.
 */
export function applyProgressionToEntry(
  entry: SessionEntry,
  suggestion: ProgressionSuggestion,
  mode: 'apply' | 'revert',
): SessionEntry {
  const indexByPlannedId = new Map<string, number>();
  suggestion.eligiblePlannedSetIds.forEach((id, i) => indexByPlannedId.set(id, i));

  return {
    ...entry,
    sets: entry.sets.map((s) => {
      if (s.completed || !s.plannedSetId) return s;
      const wi = indexByPlannedId.get(s.plannedSetId);
      if (wi === undefined) return s;
      if (mode === 'revert') {
        const prevRep = suggestion.previousReps[wi];
        return {
          ...s,
          actual: {
            ...s.actual,
            load: { ...suggestion.previousLoad },
            reps: prevRep !== undefined ? prevRep : s.actual.reps,
          },
        };
      }
      return {
        ...s,
        actual: {
          ...s.actual,
          load: { ...suggestion.load },
          reps: suggestion.reps[wi]!,
        },
      };
    }),
  };
}
