// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { BUILTIN_EQUIPMENT_PROFILES } from './equipment';
import { createProgram, newSet, newSlot, updateDay } from './program-ops';
import type { PlannedSet, Slot } from './schema/program';
import type { LoggedSet, Session } from './schema/session';
import { DEFAULT_SETTINGS } from './schema/settings';
import {
  addEntry,
  addSet,
  afterSet,
  applySessionRestOverride,
  completeSet,
  detectPRs,
  entryIntensityMode,
  finishSession,
  lastPerformance,
  loadStepSize,
  newLoggedSet,
  removeEntry,
  removeSet,
  replaceExercise,
  resolveSessionRestSec,
  resolveTargetLoad,
  skipSession,
  startSession,
  stepLoad,
  summarizeSets,
  targetSnapshot,
  uncompleteSet,
  updateSet,
  type ExerciseInfo,
  type SessionDraft,
  type StartContext,
} from './session-ops';
import { makeSession, makeSet, makeTrainee, T0 } from './test-fixtures';

const kg = (value: number) => ({ value, unit: 'kg' as const });
const barbell = BUILTIN_EQUIPMENT_PROFILES.find((p) => p.id === 'builtin:kg_barbell')!;
const dumbbellLb = BUILTIN_EQUIPMENT_PROFILES.find((p) => p.id === 'builtin:lb_dumbbell')!;

const EXERCISES: Record<string, ExerciseInfo> = {
  bb_back_squat: { loadType: 'load', defaultEquipmentProfileId: 'builtin:kg_barbell' },
  bw_pull_up: { loadType: 'bw_plus', defaultEquipmentProfileId: null },
  bw_assisted_pull_up: { loadType: 'assisted', defaultEquipmentProfileId: null },
  bw_plank: { loadType: 'time', defaultEquipmentProfileId: null },
};

function plannedSet(over: Partial<PlannedSet['target']>, type: PlannedSet['type'] = 'working') {
  const s = newSet(1, type);
  return { ...s, target: { ...s.target, ...over } };
}

function ctx(over: Partial<StartContext> = {}): StartContext {
  return {
    trainee: makeTrainee({
      manual1RM: [{ exerciseId: 'bb_back_squat', load: kg(100), date: '2026-01-01' }],
      bodyMetrics: [{ date: '2026-11-01', bodyweight: kg(70) }],
    }),
    date: '2026-12-01',
    now: '2026-12-01T10:00:00+08:00',
    history: [],
    settings: DEFAULT_SETTINGS,
    profiles: BUILTIN_EQUIPMENT_PROFILES,
    exercise: (id) => EXERCISES[id],
    ...over,
  };
}

function programWith(slots: Slot[]) {
  const p = createProgram({ name: 'P', weeks: 1, daysPerWeek: 2, traineeId: 't' });
  const dayId = p.weeks[0]!.days[0]!.id;
  return { program: updateDay(p, dayId, (d) => ({ ...d, slots })), dayId };
}

function slot(exerciseId: string, sets: PlannedSet[], over: Partial<Slot> = {}): Slot {
  return { ...newSlot(1, exerciseId), sets, ...over };
}

describe('startSession', () => {
  it('fixes %1RM loads at start and pre-fills actual values from targets', () => {
    const { program, dayId } = programWith([
      slot('bb_back_squat', [
        plannedSet({ reps: { min: 8, max: 10 }, pct1RM: 75, rir: 2 }),
        plannedSet({ reps: { min: 5, max: 5 }, load: kg(90), rpe: 8 }, 'drop'),
      ]),
    ]);
    const c = ctx();
    const s = startSession(c, program, dayId);
    expect(s).toMatchObject({
      traineeId: c.trainee.id,
      programId: program.id,
      weekId: program.weeks[0]!.id,
      dayId,
      status: 'in_progress',
      startedAt: c.now,
      bodyweight: kg(70),
    });
    const [a, b] = s.entries[0]!.sets;
    expect(a!.target).toEqual({ reps: 8, load: kg(75), rpe: null, rir: 2 });
    expect(a!.actual).toEqual(a!.target);
    expect(a!.plannedSetId).toBe(program.weeks[0]!.days[0]!.slots[0]!.sets[0]!.id);
    expect(b).toMatchObject({ type: 'drop', target: { reps: 5, load: kg(90), rpe: 8 } });
  });

  it('pre-fills the last load when the plan has none, only for loaded exercises', () => {
    const t = makeTrainee({ bodyMetrics: [] });
    const history = [
      makeSession(t.id, '2026-11-20', [makeSet({ actual: { reps: 5, load: kg(60), rpe: null } })]),
    ];
    const { program, dayId } = programWith([
      slot('bb_back_squat', [plannedSet({}), plannedSet({})]),
      slot('bw_plank', [plannedSet({ durationSec: 60 })]),
      slot('mystery', [plannedSet({})]),
    ]);
    const s = startSession(ctx({ trainee: t, history }), program, dayId);
    expect(s.entries[0]!.sets.map((x) => x.actual.load)).toEqual([kg(60), kg(60)]);
    expect(s.entries[1]!.sets[0]!.actual).toEqual({
      reps: null,
      load: null,
      rpe: null,
      durationSec: 60,
    });
    expect(s.entries[2]!.sets[0]!.actual.load).toBeNull();
    expect(s.bodyweight).toBeNull();
  });

  it('starts a free session without program', () => {
    const s = startSession(ctx(), null, null);
    expect(s).toMatchObject({ programId: null, weekId: null, dayId: null, entries: [] });
  });

  it('prefills double-progression suggestions when autoProgression is enabled and keeps original behavior when off', () => {
    const t = makeTrainee({ bodyMetrics: [] });
    const history = [
      makeSession(t.id, '2026-11-20', [
        makeSet({ actual: { reps: 12, load: kg(60), rpe: null } }),
        makeSet({ actual: { reps: 12, load: kg(60), rpe: null } }),
      ]),
    ];
    const { program, dayId } = programWith([
      slot('bb_back_squat', [
        plannedSet({ reps: { min: 5, max: 5 }, load: kg(40) }, 'warmup'),
        plannedSet({ reps: { min: 8, max: 12 }, load: kg(60) }),
        plannedSet({ reps: { min: 8, max: 12 }, load: kg(60) }),
      ]),
    ]);

    const on = startSession(ctx({ trainee: t, history, autoProgression: true }), program, dayId);
    expect(on.entries[0]!.sets[0]!.actual).toMatchObject({ load: kg(40), reps: 5 }); // warmup untouched
    expect(on.entries[0]!.sets[1]!.target).toMatchObject({ load: kg(60), reps: 8 }); // target stays plan's
    expect(on.entries[0]!.sets[1]!.actual).toMatchObject({ load: kg(62.5), reps: 8 });
    expect(on.entries[0]!.sets[2]!.actual).toMatchObject({ load: kg(62.5), reps: 8 });

    const off = startSession(ctx({ trainee: t, history, autoProgression: false }), program, dayId);
    expect(off.entries[0]!.sets[1]!.actual).toMatchObject({ load: kg(60), reps: 8 });
  });
});

describe('resolveTargetLoad', () => {
  const pct = plannedSet({ pct1RM: 80 });
  it('uses the slot override profile and the trainee override', () => {
    const c = ctx();
    expect(resolveTargetLoad(pct, 'bb_back_squat', null, c)).toEqual(kg(80));
    const lb = resolveTargetLoad(pct, 'bb_back_squat', 'builtin:lb_barbell', c);
    expect(lb!.unit).toBe('lb');
  });
  it('rounds to 0.5 in the display unit without a profile, or returns null without 1RM', () => {
    const c = ctx({
      trainee: makeTrainee({
        manual1RM: [{ exerciseId: 'bw_pull_up', load: kg(101), date: '2026-01-01' }],
      }),
    });
    expect(resolveTargetLoad(pct, 'bw_pull_up', null, c)).toEqual(kg(81));
    expect(resolveTargetLoad(pct, 'unknown', null, ctx())).toBeNull();
    expect(resolveTargetLoad(plannedSet({ load: kg(50) }), 'x', null, ctx())).toEqual(kg(50));
  });
});

describe('targetSnapshot', () => {
  it('keeps distance, durationSec, and RIR directly', () => {
    const t = targetSnapshot(
      plannedSet({ distance: { value: 5, unit: 'km' }, durationSec: 1500, rir: 2 }),
      null,
    );
    expect(t).toEqual({
      reps: null,
      load: null,
      rpe: null,
      rir: 2,
      durationSec: 1500,
      distance: { value: 5, unit: 'km' },
    });
  });
});

describe('editing', () => {
  const base = (): SessionDraft => {
    const s = startSession(ctx(), null, null);
    return addEntry(s, 'bb_back_squat');
  };
  it('completes, uncompletes, adds and removes sets', () => {
    let s = base();
    const entry = s.entries[0]!;
    const setId = entry.sets[0]!.id;
    s = completeSet(s, entry.id, setId, T0);
    expect(s.entries[0]!.sets[0]).toMatchObject({ completed: true, completedAt: T0 });
    s = uncompleteSet(s, entry.id, setId);
    expect(s.entries[0]!.sets[0]).toMatchObject({ completed: false, completedAt: null });
    s = addSet(s, entry.id);
    expect(s.entries[0]!.sets).toHaveLength(2);
    expect(s.entries[0]!.sets[1]!.plannedSetId).toBeNull();
    s = removeSet(s, entry.id, setId);
    expect(s.entries[0]!.sets).toHaveLength(1);
    const empty: SessionDraft = { ...s, entries: [{ ...s.entries[0]!, sets: [] }] };
    expect(addSet(empty, entry.id).entries[0]!.sets[0]!.actual).toEqual({
      reps: null,
      load: null,
      rpe: null,
    });
    expect(removeEntry(s, entry.id).entries).toEqual([]);
  });
  it('replacing an exercise keeps the planned one, and switching back clears it', () => {
    let s = base();
    const id = s.entries[0]!.id;
    s = replaceExercise(s, id, 'db_squat');
    expect(s.entries[0]).toMatchObject({
      exerciseId: 'db_squat',
      substitutedFrom: 'bb_back_squat',
    });
    s = replaceExercise(s, id, 'goblet_squat');
    expect(s.entries[0]!.substitutedFrom).toBe('bb_back_squat');
    s = replaceExercise(s, id, 'bb_back_squat');
    expect(s.entries[0]!.substitutedFrom).toBeNull();
  });
  it('finishes or skips', () => {
    expect(finishSession(base(), T0)).toMatchObject({ status: 'completed', endedAt: T0 });
    expect(skipSession(base(), T0)).toMatchObject({ status: 'skipped', endedAt: T0 });
  });
});

describe('afterSet', () => {
  // A1/A2 superset with two rounds, then B alone.
  function session() {
    let s = startSession(ctx(), null, null);
    s = addEntry(s, 'a1');
    s = addEntry(s, 'a2');
    s = addEntry(s, 'b');
    s = { ...s, entries: s.entries.map((e, i) => (i < 2 ? { ...e, supersetGroup: 'g' } : e)) };
    for (const e of s.entries) s = addSet(s, e.id);
    return s;
  }
  const rest = (set: LoggedSet) => (set.plannedSetId ? 120 : null);

  it('rotates through a superset and rests after the last exercise', () => {
    let s = session();
    const [a1, a2, b] = s.entries;
    const ref = (e: typeof a1, i: number) => ({ entryId: e!.id, setId: e!.sets[i]!.id });

    s = completeSet(s, a1!.id, a1!.sets[0]!.id, T0);
    expect(afterSet(s, ref(a1, 0), rest, 90)).toEqual({ restSec: null, next: ref(a2, 0) });
    s = completeSet(s, a2!.id, a2!.sets[0]!.id, T0);
    expect(afterSet(s, ref(a2, 0), rest, 90)).toEqual({ restSec: 90, next: ref(a1, 1) });
    s = completeSet(s, a1!.id, a1!.sets[1]!.id, T0);
    s = completeSet(s, a2!.id, a2!.sets[1]!.id, T0);
    expect(afterSet(s, ref(a2, 1), rest, 90)).toEqual({ restSec: 90, next: ref(b, 0) });
    s = completeSet(s, b!.id, b!.sets[0]!.id, T0);
    s = completeSet(s, b!.id, b!.sets[1]!.id, T0);
    expect(afterSet(s, ref(b, 1), rest, 60)).toEqual({ restSec: 60, next: null });
  });

  it('uses the planned rest and ignores unknown sets', () => {
    const s = session();
    const b = s.entries[2]!;
    const planned = {
      ...s,
      entries: s.entries.map((e) =>
        e.id === b.id ? { ...e, sets: e.sets.map((x) => ({ ...x, plannedSetId: 'p' })) } : e,
      ),
    };
    expect(afterSet(planned, { entryId: b.id, setId: b.sets[0]!.id }, rest, 90).restSec).toBe(120);
    expect(afterSet(s, { entryId: 'x', setId: 'y' }, rest, 90)).toEqual({
      restSec: null,
      next: null,
    });
  });
});

describe('stepLoad', () => {
  it('follows the equipment profile in its unit', () => {
    expect(stepLoad(60, 'kg', barbell, 1)).toBe(62.5);
    expect(stepLoad(60, 'kg', barbell, -1)).toBe(57.5);
    expect(stepLoad(20, 'kg', barbell, -1)).toBe(20);
    expect(stepLoad(1000, 'kg', barbell, 1)).toBe(327.5);
    expect(stepLoad(7, 'lb', dumbbellLb, 1)).toBe(10);
  });
  it('falls back to 2.5 kg or 5 lb steps', () => {
    expect(stepLoad(60, 'lb', barbell, 1)).toBe(65);
    expect(stepLoad(0, 'kg', null, -1)).toBe(0);
    expect(stepLoad(10, 'kg', null, 1)).toBe(12.5);
  });
});

describe('history', () => {
  const t = makeTrainee();
  const set = (load: number, reps: number, over: Partial<LoggedSet> = {}) =>
    makeSet({ actual: { reps, load: kg(load), rpe: null }, ...over });

  it('finds the latest earlier performance', () => {
    const older = makeSession(t.id, '2026-11-01', [set(70, 8)]);
    const sameDayEarly = makeSession(t.id, '2026-11-10', [set(75, 8)], {
      startedAt: '2026-11-10T08:00:00Z',
    });
    const sameDayLate = makeSession(t.id, '2026-11-10', [set(80, 8), set(80, 7)], {
      startedAt: '2026-11-10T18:00:00Z',
    });
    const warmupOnly = makeSession(t.id, '2026-11-20', [set(40, 10, { type: 'warmup' })]);
    const future = makeSession(t.id, '2026-12-30', [set(90, 1)]);
    const deleted = makeSession(t.id, '2026-11-25', [set(99, 1)], { deletedAt: T0 });
    const other = makeSession('someone-else', '2026-11-26', [set(99, 1)]);
    const history = [older, sameDayLate, sameDayEarly, warmupOnly, future, deleted, other];
    const last = lastPerformance(history, t.id, 'bb_back_squat', { before: '2026-12-01' })!;
    expect(last.date).toBe('2026-11-10');
    expect(summarizeSets(last.sets)).toBe('80 kg × 8, 7');
    expect(
      lastPerformance(history, t.id, 'bb_back_squat', {
        before: '2026-12-01',
        excludeSessionId: sameDayLate.id,
      })!.sets[0]!.actual.load,
    ).toEqual(kg(75));
    expect(lastPerformance([], t.id, 'x', { before: '2026-12-01' })).toBeNull();
  });

  it('summarizes loads, bodyweight reps, time and distance', () => {
    const sets = [
      set(80, 8),
      set(85, 5),
      newLoggedSet({ reps: 10, load: null, rpe: null }),
      newLoggedSet({ reps: null, load: null, rpe: null }),
      newLoggedSet({ reps: null, load: null, rpe: null, durationSec: 60 }),
      newLoggedSet({ reps: null, load: null, rpe: null, distance: { value: 5, unit: 'km' } }),
    ];
    expect(summarizeSets(sets)).toBe('80 kg × 8 · 85 kg × 5 · × 10, — · 60 s · 5 km');
    expect(summarizeSets([])).toBe('');
  });
});

describe('detectPRs', () => {
  const trainee = makeTrainee({ bodyMetrics: [{ date: '2026-01-01', bodyweight: kg(70) }] });
  const options = { formula: 'epley' as const, useRpe: false };
  const loadType = (id: string) => EXERCISES[id]?.loadType ?? 'load';
  const set = (load: number, reps: number, over: Partial<LoggedSet> = {}) =>
    makeSet({ actual: { reps, load: kg(load), rpe: null }, ...over });

  it('marks new best e1RM and heaviest load after a previous record exists', () => {
    const before = makeSession(trainee.id, '2026-11-01', [set(100, 5)]);
    const now: Session = makeSession(trainee.id, '2026-12-01', [
      set(40, 10, { type: 'warmup' }),
      set(100, 6),
      set(105, 1),
      set(110, 1, { completed: false }),
    ]);
    const prs = detectPRs(now, [before, now], { trainee, loadType, options });
    const ids = now.entries[0]!.sets.map((s) => s.id);
    expect(prs.get(ids[1]!)).toEqual(['e1rm']);
    expect(prs.get(ids[2]!)).toEqual(['weight']);
    expect(prs.has(ids[0]!)).toBe(false);
    expect(prs.has(ids[3]!)).toBe(false);
  });

  it('first time is not a record; bw_plus uses bodyweight; assisted has no weight PR', () => {
    const first = makeSession(trainee.id, '2026-12-01', [set(100, 5)]);
    expect(detectPRs(first, [], { trainee, loadType, options }).size).toBe(0);

    const pull = (load: number, date: string) =>
      makeSession(trainee.id, date, [set(load, 5)], {}, 'bw_pull_up');
    const prs = detectPRs(pull(10, '2026-12-01'), [pull(5, '2026-11-01')], {
      trainee,
      loadType,
      options,
    });
    expect([...prs.values()][0]).toEqual(['e1rm', 'weight']);

    const assisted = (load: number, date: string) =>
      makeSession(trainee.id, date, [set(load, 5)], {}, 'bw_assisted_pull_up');
    const a = detectPRs(assisted(30, '2026-12-01'), [assisted(20, '2026-11-01')], {
      trainee,
      loadType,
      options,
    });
    expect(a.size).toBe(0);

    const ignored = [
      makeSession(trainee.id, '2026-11-01', [set(200, 5)], { deletedAt: T0 }),
      makeSession('other', '2026-11-01', [set(200, 5)]),
      makeSession(trainee.id, '2026-12-31', [set(200, 5)]),
      makeSession(trainee.id, '2026-11-01', [set(50, 5)], {}, 'other_exercise'),
    ];
    const s = makeSession(trainee.id, '2026-12-01', [set(100, 5)]);
    expect(detectPRs(s, ignored, { trainee, loadType, options }).size).toBe(0);
  });
});

describe('edge cases', () => {
  it('skips finished partners in a superset and handles missing start times', () => {
    let s = startSession(ctx(), null, null);
    s = addEntry(s, 'a1');
    s = addEntry(s, 'a2');
    s = { ...s, entries: s.entries.map((e) => ({ ...e, supersetGroup: 'g' })) };
    const [a1, a2] = s.entries;
    s = completeSet(s, a2!.id, a2!.sets[0]!.id, T0);
    s = completeSet(s, a1!.id, a1!.sets[0]!.id, T0);
    expect(afterSet(s, { entryId: a1!.id, setId: a1!.sets[0]!.id }, () => null, 30)).toEqual({
      restSec: 30,
      next: null,
    });

    const t = makeTrainee();
    const mk = (load: number, startedAt: string | null) =>
      makeSession(
        t.id,
        '2026-11-10',
        [makeSet({ actual: { reps: 5, load: kg(load), rpe: null } })],
        {
          startedAt,
        },
      );
    const last = lastPerformance(
      [mk(50, null), mk(60, null), mk(70, '2026-11-10T09:00:00Z')],
      t.id,
      'bb_back_squat',
      {
        before: '2026-12-01',
      },
    );
    expect(last!.sets[0]!.actual.load).toEqual(kg(70));
  });

  it('carries completed load into the next set only when the next set has no load', () => {
    let s = startSession(ctx(), null, null);
    s = addEntry(s, 'bb_back_squat');
    const eId = s.entries[0]!.id;
    s = addSet(s, eId);
    s = addSet(s, eId);
    const [s1, s2, s3] = s.entries[0]!.sets;
    s = updateSet(s, eId, s1!.id, (x) => ({ ...x, actual: { ...x.actual, load: kg(80) } }));
    s = updateSet(s, eId, s3!.id, (x) => ({ ...x, actual: { ...x.actual, load: kg(90) } }));

    // Completing s1 fills empty s2 with 80 kg
    s = completeSet(s, eId, s1!.id, T0);
    expect(s.entries[0]!.sets[1]!.actual.load).toEqual(kg(80));

    // Completing s2 does NOT overwrite already-filled s3 (90 kg)
    s = completeSet(s, eId, s2!.id, T0);
    expect(s.entries[0]!.sets[2]!.actual.load).toEqual(kg(90));

    // Unknown setId is a no-op
    expect(completeSet(s, eId, 'missing', T0)).toEqual(s);
  });

  it('applies and resolves in-session rest overrides per entry or for the whole session', () => {
    let s = startSession(ctx(), null, null);
    s = addEntry(s, 'bb_back_squat');
    s = addEntry(s, 'bb_bench_press');
    const [e1] = s.entries;

    // Default precedence: entry override > session override > planned > default
    expect(
      resolveSessionRestSec({
        session: s,
        entry: e1!,
        plannedRestSec: 120,
        defaultRestSec: 90,
      }),
    ).toBe(120);
    expect(
      resolveSessionRestSec({
        session: s,
        entry: e1!,
        plannedRestSec: null,
        defaultRestSec: 90,
      }),
    ).toBe(90);

    // Entry-only override affects e1, leaves e2 untouched
    const entryScoped = applySessionRestOverride(s, {
      restSec: 150,
      scope: 'entry',
      entryId: e1!.id,
    });
    expect(
      resolveSessionRestSec({
        session: entryScoped,
        entry: entryScoped.entries[0]!,
        plannedRestSec: 120,
        defaultRestSec: 90,
      }),
    ).toBe(150);
    expect(
      resolveSessionRestSec({
        session: entryScoped,
        entry: entryScoped.entries[1]!,
        plannedRestSec: 120,
        defaultRestSec: 90,
      }),
    ).toBe(120);

    // Session-wide override sets session.restSecOverride and clears per-entry overrides
    const sessionScoped = applySessionRestOverride(entryScoped, {
      restSec: 75,
      scope: 'session',
      entryId: e1!.id,
    });
    expect(sessionScoped.restSecOverride).toBe(75);
    expect(sessionScoped.entries[0]!.restSecOverride).toBeNull();
    expect(
      resolveSessionRestSec({
        session: sessionScoped,
        entry: sessionScoped.entries[0]!,
        plannedRestSec: 120,
        defaultRestSec: 90,
      }),
    ).toBe(75);
  });

  it('detects entryIntensityMode and loadStepSize across all equipment profile modes', () => {
    const baseEntry = { sets: [newLoggedSet({ reps: 8, load: kg(60), rpe: null })] };
    expect(entryIntensityMode(baseEntry)).toBe('none');
    expect(entryIntensityMode(baseEntry, [plannedSet({ rir: 2 })])).toBe('rir');
    expect(entryIntensityMode(baseEntry, [plannedSet({ rpe: 8 })])).toBe('rpe');
    expect(entryIntensityMode(baseEntry, [plannedSet({})])).toBe('none');
    expect(
      entryIntensityMode({ sets: [newLoggedSet({ reps: 8, load: kg(60), rpe: null, rir: 2 })] }),
    ).toBe('rir');
    expect(entryIntensityMode({ sets: [newLoggedSet({ reps: 8, load: kg(60), rpe: 8 })] })).toBe(
      'rpe',
    );

    const kgStep = BUILTIN_EQUIPMENT_PROFILES.find((p) => p.id === 'builtin:kg_barbell')!;
    const lbStep = BUILTIN_EQUIPMENT_PROFILES.find((p) => p.id === 'builtin:lb_dumbbell')!;
    expect(loadStepSize('kg', kgStep)).toBe(2.5);
    expect(loadStepSize('lb', lbStep)).toBe(5);
    expect(loadStepSize('kg', null)).toBe(2.5);
    expect(loadStepSize('lb', null)).toBe(5);
    expect(
      loadStepSize('kg', {
        id: 'p1',
        createdAt: T0,
        updatedAt: T0,
        name: 'List',
        unit: 'kg',
        mode: 'list',
        list: [10, 15, 22.5, 22.5],
      }),
    ).toBe(5);
    expect(
      loadStepSize('kg', {
        id: 'p2',
        createdAt: T0,
        updatedAt: T0,
        name: 'Plates',
        unit: 'kg',
        mode: 'plates',
        bar: 20,
        plates: [
          { weight: 20, pairs: 2 },
          { weight: 1.25, pairs: 1 },
        ],
      }),
    ).toBe(2.5);
    expect(
      loadStepSize('kg', {
        id: 'p3',
        createdAt: T0,
        updatedAt: T0,
        name: 'Single list',
        unit: 'kg',
        mode: 'list',
        list: [10],
      }),
    ).toBe(2.5);
    expect(
      loadStepSize('kg', {
        id: 'p4',
        createdAt: T0,
        updatedAt: T0,
        name: 'Duplicate list',
        unit: 'kg',
        mode: 'list',
        list: [10, 10],
      }),
    ).toBe(2.5);
  });
});
