// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Pure operations on training sessions (§5.4). Every function returns new objects.
import { bodyweightKgFor, currentE1rm, setE1rm, type E1rmOptions } from './e1rm';
import { availableWeights, resolveProfileId, traineeOverrideFor } from './equipment';
import { uuidv7 } from './ids';
import { pctToLoad } from './pct';
import { suggestProgression } from './progression';
import type { IdGen } from './program-ops';
import type { EquipmentProfile } from './schema/equipment';
import type { LoadType } from './schema/exercise';
import type { PlannedSet, Program, SetType } from './schema/program';
import type { LoggedSet, Session, SessionEntry } from './schema/session';
import type { Settings } from './schema/settings';
import type { Trainee } from './schema/trainee';
import { latestBodyweight } from './trainee-ops';
import { fromKg, toKg, type Weight, type WeightUnit } from './units';

/** A session without repository-stamped timestamps. */
export type SessionDraft = Omit<Session, 'createdAt' | 'updatedAt'>;
export type Performance = LoggedSet['actual'];

export interface ExerciseInfo {
  loadType: LoadType;
  defaultEquipmentProfileId: string | null;
}

const EMPTY: Performance = { reps: null, load: null, rpe: null };
const usesLoad = (t: LoadType) => t === 'load' || t === 'bw_plus' || t === 'assisted';

export function newLoggedSet(
  actual: Performance,
  type: SetType = 'working',
  id: IdGen = uuidv7,
  target: Performance | null = null,
  plannedSetId: string | null = null,
): LoggedSet {
  return {
    id: id(),
    plannedSetId,
    type,
    target,
    actual,
    completed: false,
    completedAt: null,
    note: '',
  };
}

// --- history --------------------------------------------------------------

export interface LastPerformance {
  date: string;
  sets: LoggedSet[];
}

/**
 * The most recent earlier session (by date, then start time) with completed
 * working sets of this exercise (§5.4 LG-4).
 */
export function lastPerformance(
  history: readonly Session[],
  traineeId: string,
  exerciseId: string,
  options: { before: string; excludeSessionId?: string },
): LastPerformance | null {
  let best: { session: Session; sets: LoggedSet[] } | null = null;
  for (const s of history) {
    if (s.deletedAt || s.traineeId !== traineeId || s.id === options.excludeSessionId) continue;
    if (s.date > options.before) continue;
    const sets = s.entries
      .filter((e) => e.exerciseId === exerciseId)
      .flatMap((e) => e.sets)
      .filter((x) => x.completed && x.type !== 'warmup');
    if (sets.length === 0) continue;
    const newer =
      !best ||
      s.date > best.session.date ||
      (s.date === best.session.date && (s.startedAt ?? '') > (best.session.startedAt ?? ''));
    if (newer) best = { session: s, sets };
  }
  return best && { date: best.session.date, sets: best.sets };
}

const fmt = (n: number) => String(Math.round(n * 100) / 100);
const weightText = (w: Weight) => `${fmt(w.value)} ${w.unit}`;

/** "80 kg × 8, 8, 7", or "80 kg × 8 · 85 kg × 5" when the load changes. */
export function summarizeSets(sets: readonly LoggedSet[]): string {
  const parts: string[] = [];
  let currentLoad: string | null | undefined;
  let reps: string[] = [];
  const flush = () => {
    if (reps.length === 0) return;
    parts.push(currentLoad ? `${currentLoad} × ${reps.join(', ')}` : `× ${reps.join(', ')}`);
    reps = [];
  };
  for (const s of sets) {
    const a = s.actual;
    if (a.distance) {
      flush();
      currentLoad = undefined;
      parts.push(`${fmt(a.distance.value)} ${a.distance.unit}`);
    } else if (a.durationSec != null && a.reps === null) {
      flush();
      currentLoad = undefined;
      parts.push(`${a.durationSec} s`);
    } else {
      const load = a.load ? weightText(a.load) : null;
      if (load !== currentLoad) flush();
      currentLoad = load;
      reps.push(a.reps === null ? '—' : String(a.reps));
    }
  }
  flush();
  return parts.join(' · ');
}

// --- starting a session ---------------------------------------------------

export interface StartContext {
  trainee: Trainee;
  date: string;
  /** ISO timestamp the session starts at. */
  now: string;
  history: readonly Session[];
  settings: Pick<Settings, 'e1rmFormula' | 'e1rmUseRpe' | 'pctRounding' | 'displayUnit'>;
  profiles: readonly EquipmentProfile[];
  exercise: (id: string) => ExerciseInfo | undefined;
  /** Device-local double-progression toggle (M14); defaults to false when omitted. */
  autoProgression?: boolean;
}

function e1rmOptions(settings: StartContext['settings']): E1rmOptions {
  return { formula: settings.e1rmFormula, useRpe: settings.e1rmUseRpe };
}

/**
 * The target load of a planned set, fixed at start (§5.3 PG-7): a %1RM is
 * converted with today's 1RM and snapped to the equipment profile.
 */
export function resolveTargetLoad(
  planned: PlannedSet,
  exerciseId: string,
  slotProfileId: string | null,
  ctx: StartContext,
): Weight | null {
  const { target } = planned;
  if (target.pct1RM === null) return target.load;
  const info = ctx.exercise(exerciseId);
  const oneRm = currentE1rm({
    trainee: ctx.trainee,
    exerciseId,
    loadType: info?.loadType ?? 'load',
    sessions: ctx.history,
    asOf: ctx.date,
    options: e1rmOptions(ctx.settings),
  });
  if (!oneRm) return null;
  const profileId = resolveProfileId({
    exerciseDefault: info?.defaultEquipmentProfileId,
    traineeOverride: traineeOverrideFor(ctx.trainee, exerciseId),
    slotOverride: slotProfileId,
  });
  const profile = ctx.profiles.find((p) => p.id === profileId);
  if (profile) {
    const snapped = pctToLoad(oneRm.kg, target.pct1RM, profile, ctx.settings.pctRounding)!;
    return { value: snapped.value, unit: snapped.unit };
  }
  const unit = ctx.settings.displayUnit;
  return { value: Math.round(fromKg((oneRm.kg * target.pct1RM) / 100, unit) * 2) / 2, unit };
}

/** Planned target → the snapshot stored on the logged set (schema v2 preserves RIR directly). */
export function targetSnapshot(planned: PlannedSet, load: Weight | null): Performance {
  const t = planned.target;
  return {
    reps: t.reps ? t.reps.min : null,
    load,
    rpe: t.rpe,
    ...(t.rir !== null ? { rir: t.rir } : {}),
    ...(t.durationSec != null ? { durationSec: t.durationSec } : {}),
    ...(t.distance ? { distance: t.distance } : {}),
  };
}

/** Start a session from a program day, or a free session when program is null (§5.4 LG-1, LG-2, M14). */
export function startSession(
  ctx: StartContext,
  program: Pick<Program, 'id' | 'weeks'> | null,
  dayId: string | null,
  id: IdGen = uuidv7,
): SessionDraft {
  const week = program?.weeks.find((w) => w.days.some((d) => d.id === dayId)) ?? null;
  const day = week?.days.find((d) => d.id === dayId) ?? null;
  const entries: SessionEntry[] = (day?.slots ?? []).map((slot) => {
    const info = ctx.exercise(slot.exerciseId);
    const last = lastPerformance(ctx.history, ctx.trainee.id, slot.exerciseId, {
      before: ctx.date,
    });
    const suggestion = ctx.autoProgression
      ? suggestProgression({
          plannedSets: slot.sets,
          history: ctx.history,
          trainee: ctx.trainee,
          exerciseId: slot.exerciseId,
          before: ctx.date,
          exerciseDefaultProfileId: info?.defaultEquipmentProfileId,
          slotProfileId: slot.equipmentProfileId,
          profiles: ctx.profiles,
          displayUnit: ctx.settings.displayUnit,
        })
      : null;
    const eligibleIndexById = new Map<string, number>();
    suggestion?.eligiblePlannedSetIds.forEach((pid, idx) => eligibleIndexById.set(pid, idx));

    return {
      id: id(),
      slotId: slot.id,
      exerciseId: slot.exerciseId,
      substitutedFrom: null,
      supersetGroup: slot.supersetGroup,
      equipmentProfileId: slot.equipmentProfileId,
      sets: slot.sets.map((planned, i) => {
        const target = targetSnapshot(
          planned,
          resolveTargetLoad(planned, slot.exerciseId, slot.equipmentProfileId, ctx),
        );
        const sugIdx = eligibleIndexById.get(planned.id);
        if (suggestion && sugIdx !== undefined) {
          const actual: Performance = {
            ...target,
            load: { ...suggestion.load },
            reps: suggestion.reps[sugIdx]!,
          };
          return newLoggedSet(actual, planned.type, id, target, planned.id);
        }
        const previous = last?.sets[Math.min(i, last.sets.length - 1)]?.actual.load ?? null;
        const actual: Performance = {
          ...target,
          load: target.load ?? (info && usesLoad(info.loadType) ? previous : null),
        };
        return newLoggedSet(actual, planned.type, id, target, planned.id);
      }),
    };
  });
  return {
    id: id(),
    traineeId: ctx.trainee.id,
    programId: day ? program!.id : null,
    weekId: week?.id ?? null,
    dayId: day?.id ?? null,
    date: ctx.date,
    startedAt: ctx.now,
    endedAt: null,
    status: 'in_progress',
    bodyweight: latestBodyweight(ctx.trainee)?.weight ?? null,
    note: '',
    entries,
  };
}

// --- editing ----------------------------------------------------------------

export function updateEntry<S extends SessionDraft>(
  session: S,
  entryId: string,
  fn: (entry: SessionEntry) => SessionEntry,
): S {
  return { ...session, entries: session.entries.map((e) => (e.id === entryId ? fn(e) : e)) };
}

export function updateSet<S extends SessionDraft>(
  session: S,
  entryId: string,
  setId: string,
  fn: (set: LoggedSet) => LoggedSet,
): S {
  return updateEntry(session, entryId, (e) => ({
    ...e,
    sets: e.sets.map((s) => (s.id === setId ? fn(s) : s)),
  }));
}

/**
 * One tap: mark the set done (§5.4 LG-3).
 * If the completed set has a load and the immediately following set has none, carry it forward.
 */
export function completeSet<S extends SessionDraft>(
  session: S,
  entryId: string,
  setId: string,
  now: string,
): S {
  return updateEntry(session, entryId, (entry) => {
    const idx = entry.sets.findIndex((s) => s.id === setId);
    if (idx === -1) return entry;
    const completedLoad = entry.sets[idx]!.actual.load;
    return {
      ...entry,
      sets: entry.sets.map((s, i) => {
        if (i === idx) return { ...s, completed: true, completedAt: now };
        if (i === idx + 1 && completedLoad && s.actual.load === null) {
          return { ...s, actual: { ...s.actual, load: { ...completedLoad } } };
        }
        return s;
      }),
    };
  });
}

export function uncompleteSet<S extends SessionDraft>(
  session: S,
  entryId: string,
  setId: string,
): S {
  return updateSet(session, entryId, setId, (s) => ({ ...s, completed: false, completedAt: null }));
}

/** Extra set copying the last one's values, outside the plan (§5.4 LG-5). */
export function addSet<S extends SessionDraft>(session: S, entryId: string, id: IdGen = uuidv7): S {
  return updateEntry(session, entryId, (e) => {
    const last = e.sets.at(-1);
    const actual = last ? structuredClone(last.actual) : { ...EMPTY };
    return { ...e, sets: [...e.sets, newLoggedSet(actual, last?.type ?? 'working', id)] };
  });
}

export function removeSet<S extends SessionDraft>(session: S, entryId: string, setId: string): S {
  return updateEntry(session, entryId, (e) => ({
    ...e,
    sets: e.sets.filter((s) => s.id !== setId),
  }));
}

/** Swap the exercise but remember what the plan said (§5.4 LG-5). */
export function replaceExercise<S extends SessionDraft>(
  session: S,
  entryId: string,
  exerciseId: string,
): S {
  return updateEntry(session, entryId, (e) => {
    const original = e.substitutedFrom ?? e.exerciseId;
    return {
      ...e,
      exerciseId,
      substitutedFrom: original === exerciseId ? null : original,
      equipmentProfileId: null,
    };
  });
}

export function addEntry<S extends SessionDraft>(
  session: S,
  exerciseId: string,
  id: IdGen = uuidv7,
): S {
  const entry: SessionEntry = {
    id: id(),
    slotId: null,
    exerciseId,
    substitutedFrom: null,
    supersetGroup: null,
    equipmentProfileId: null,
    sets: [newLoggedSet({ ...EMPTY }, 'working', id)],
  };
  return { ...session, entries: [...session.entries, entry] };
}

export function removeEntry<S extends SessionDraft>(session: S, entryId: string): S {
  return { ...session, entries: session.entries.filter((e) => e.id !== entryId) };
}

export function finishSession<S extends SessionDraft>(session: S, now: string): S {
  return { ...session, status: 'completed', endedAt: now };
}

export function skipSession<S extends SessionDraft>(session: S, now: string): S {
  return { ...session, status: 'skipped', endedAt: now };
}

// --- flow -------------------------------------------------------------------

export interface SetRef {
  entryId: string;
  setId: string;
}

/** Indexes of the entries in the same superset as entries[index] (contiguous run). */
function groupRange(entries: readonly SessionEntry[], index: number): [number, number] {
  const group = entries[index]!.supersetGroup;
  if (group === null) return [index, index];
  let start = index;
  let end = index;
  while (start > 0 && entries[start - 1]!.supersetGroup === group) start--;
  while (end < entries.length - 1 && entries[end + 1]!.supersetGroup === group) end++;
  return [start, end];
}

const firstOpen = (e: SessionEntry): SetRef | null => {
  const s = e.sets.find((x) => !x.completed);
  return s ? { entryId: e.id, setId: s.id } : null;
};

/**
 * What happens after a set is completed (§5.3 PG-6, §5.4 LG-3). In a superset
 * the next exercise of the group follows with no rest; rest starts after the
 * last one, then the round repeats. Returns the rest in seconds (null = none)
 * and the next set to do.
 */
export function afterSet(
  session: SessionDraft,
  done: SetRef,
  restFor: (set: LoggedSet) => number | null,
  defaultRestSec: number,
): { restSec: number | null; next: SetRef | null } {
  const entries = session.entries;
  const index = entries.findIndex((e) => e.id === done.entryId);
  const set = entries[index]?.sets.find((s) => s.id === done.setId);
  if (!set) return { restSec: null, next: null };
  const [start, end] = groupRange(entries, index);

  for (let i = index + 1; i <= end; i++) {
    const next = firstOpen(entries[i]!);
    if (next) return { restSec: null, next };
  }
  const restSec = restFor(set) ?? defaultRestSec;
  for (let i = start; i < entries.length; i++) {
    const next = firstOpen(entries[i]!);
    if (next) return { restSec, next };
  }
  return { restSec, next: null };
}

/** Increment displayed on the quick-adjust buttons (§7.4), falling back to 2.5 kg / 5 lb. */
export function loadStepSize(unit: WeightUnit, profile: EquipmentProfile | null): number {
  if (profile && profile.unit === unit) {
    if (profile.mode === 'step') return profile.step;
    if (profile.mode === 'list' && profile.list.length >= 2) {
      const sorted = [...profile.list].sort((a, b) => a - b);
      let best = Infinity;
      for (let i = 1; i < sorted.length; i++) {
        const diff = Math.round((sorted[i]! - sorted[i - 1]!) * 1e6) / 1e6;
        if (diff > 0 && diff < best) best = diff;
      }
      if (Number.isFinite(best)) return best;
    }
    if (profile.mode === 'plates' && profile.plates.length > 0) {
      const smallest = Math.min(...profile.plates.map((p) => p.weight));
      return Math.round(smallest * 2 * 1e6) / 1e6;
    }
  }
  return unit === 'kg' ? 2.5 : 5;
}

/** Apply an in-session rest override to either one exercise entry or the whole session (never modifies the program). */
export function applySessionRestOverride<S extends SessionDraft>(
  session: S,
  args: { restSec: number; scope: 'entry' | 'session'; entryId: string },
): S {
  const restSec = Math.max(0, Math.round(args.restSec));
  if (args.scope === 'entry') {
    return updateEntry(session, args.entryId, (e) => ({ ...e, restSecOverride: restSec }));
  }
  return {
    ...session,
    restSecOverride: restSec,
    entries: session.entries.map((e) => ({ ...e, restSecOverride: null })),
  };
}

/** Resolve rest seconds for a set: entry override -> session override -> planned set rest -> default. */
export function resolveSessionRestSec(args: {
  session: Pick<SessionDraft, 'restSecOverride'>;
  entry: Pick<SessionEntry, 'restSecOverride'>;
  plannedRestSec: number | null;
  defaultRestSec: number;
}): number {
  return (
    args.entry.restSecOverride ??
    args.session.restSecOverride ??
    args.plannedRestSec ??
    args.defaultRestSec
  );
}

export type IntensityMode = 'none' | 'rpe' | 'rir';

/** Determine whether an exercise entry tracks RPE, RIR, or neither. */
export function entryIntensityMode(
  entry: Pick<SessionEntry, 'sets'>,
  plannedSets?: readonly PlannedSet[],
): IntensityMode {
  if (plannedSets) {
    if (plannedSets.some((p) => p.target.rir !== null)) return 'rir';
    if (plannedSets.some((p) => p.target.rpe !== null)) return 'rpe';
  }
  if (entry.sets.some((s) => s.target?.rir != null || s.actual.rir != null)) return 'rir';
  if (entry.sets.some((s) => s.target?.rpe != null || s.actual.rpe != null)) return 'rpe';
  return 'none';
}

/** The next weight the equipment can produce, up (+1) or down (−1) (§5.4 operating principle). */
export function stepLoad(
  value: number,
  unit: WeightUnit,
  profile: EquipmentProfile | null,
  direction: 1 | -1,
): number {
  if (profile && profile.unit === unit) {
    const weights = availableWeights(profile);
    if (direction === 1) return weights.find((w) => w > value + 1e-9) ?? weights.at(-1)!;
    return [...weights].reverse().find((w) => w < value - 1e-9) ?? weights[0]!;
  }
  const step = unit === 'kg' ? 2.5 : 5;
  return Math.max(0, Math.round((value + direction * step) * 1e6) / 1e6);
}

// --- personal records ---------------------------------------------------------

export type PrKind = 'e1rm' | 'weight';

/**
 * Sets in this session that beat the trainee's earlier best e1RM or heaviest
 * load for the exercise (§5.4 LG-7). The first time an exercise is done is
 * not a record.
 */
export function detectPRs(
  session: SessionDraft,
  history: readonly Session[],
  ctx: { trainee: Trainee; loadType: (exerciseId: string) => LoadType; options: E1rmOptions },
): Map<string, PrKind[]> {
  const result = new Map<string, PrKind[]>();
  const earlier = history.filter(
    (s) =>
      !s.deletedAt &&
      s.traineeId === session.traineeId &&
      s.id !== session.id &&
      s.date <= session.date,
  );
  const exerciseIds = [...new Set(session.entries.map((e) => e.exerciseId))];
  for (const exerciseId of exerciseIds) {
    const loadType = ctx.loadType(exerciseId);
    let bestE1rm = -Infinity;
    let bestLoad = -Infinity;
    let seen = false;
    const visit = (s: Pick<Session, 'bodyweight' | 'date' | 'entries'>, mark: boolean) => {
      const bodyweightKg = loadType === 'bw_plus' ? bodyweightKgFor(s, ctx.trainee) : null;
      for (const entry of s.entries) {
        if (entry.exerciseId !== exerciseId) continue;
        for (const set of entry.sets) {
          if (!set.completed || set.type === 'warmup') continue;
          const kinds: PrKind[] = [];
          const e = setE1rm(set, { loadType, bodyweightKg }, ctx.options);
          if (e && e.kg > bestE1rm + 1e-9) {
            if (seen) kinds.push('e1rm');
            bestE1rm = e.kg;
          }
          if (set.actual.load && usesLoad(loadType) && loadType !== 'assisted') {
            const kg = toKg(set.actual.load);
            if (kg > bestLoad + 1e-9) {
              if (seen) kinds.push('weight');
              bestLoad = kg;
            }
          }
          if (!mark) seen = true;
          if (mark && kinds.length) result.set(set.id, kinds);
        }
      }
    };
    for (const s of earlier) visit(s, false);
    visit(session, true);
  }
  return result;
}
