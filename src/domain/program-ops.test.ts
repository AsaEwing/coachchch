// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { isUuidV7 } from './ids';
import {
  addDay,
  applyBulkRest,
  applySlotIntensity,
  applySlotLoadMode,
  applySlotRest,
  formatRepsRange,
  parseRepsRange,
  addWeek,
  cloneDay,
  copyDay,
  copyProgram,
  copyWeek,
  createProgram,
  linkWithNext,
  moveItem,
  newSet,
  newSlot,
  nextDay,
  normalizeSlots,
  positionLabel,
  removeDay,
  removeWeek,
  renumberSets,
  slotLabels,
  unlinkFromNext,
  updateDay,
  type ProgramDraft,
} from './program-ops';
import { Program, type Slot } from './schema/program';
import { makeSession, T0 } from './test-fixtures';

function counter(prefix = 'id') {
  let n = 0;
  return () => `${prefix}${++n}`;
}

const base = () =>
  createProgram({ name: '八週增肌', weeks: 2, daysPerWeek: 3, traineeId: 't1' }, counter());

function slots(groups: (string | null)[]): Slot[] {
  return groups.map((g, i) => ({
    ...newSlot(i + 1, 'bb_back_squat', counter(`s${i}-`)),
    id: `s${i}`,
    supersetGroup: g,
  }));
}

describe('createProgram', () => {
  it('builds weeks and days with real UUIDs that pass the schema', () => {
    const p = createProgram({
      name: 'P',
      weeks: 4,
      daysPerWeek: 3,
      traineeId: null,
      isTemplate: true,
      startDate: '2026-12-07',
    });
    expect(p.weeks).toHaveLength(4);
    expect(p.weeks[3]!.days.map((d) => d.index)).toEqual([1, 2, 3]);
    expect(isUuidV7(p.id)).toBe(true);
    expect(Program.parse({ ...p, createdAt: T0, updatedAt: T0 }).isTemplate).toBe(true);
  });
  it('defaults to a non-template without start date', () => {
    const p = base();
    expect(p.isTemplate).toBe(false);
    expect(p.startDate).toBeNull();
  });
  it('newSet and newSlot have empty targets', () => {
    expect(newSet(2).target.reps).toBeNull();
    expect(newSet(1, 'warmup').type).toBe('warmup');
    expect(newSlot(1, 'bb_deadlift').sets).toHaveLength(1);
  });
});

describe('copies', () => {
  it('copyWeek inserts a renumbered deep copy with new ids', () => {
    const p = base();
    const day = p.weeks[0]!.days[0]!;
    const withSlot = updateDay(p, day.id, (d) => ({ ...d, slots: [newSlot(1, 'bb_back_squat')] }));
    const copied = copyWeek(withSlot, p.weeks[0]!.id);
    expect(copied.weeks.map((w) => w.index)).toEqual([1, 2, 3]);
    expect(copied.weeks[1]!.id).not.toBe(p.weeks[0]!.id);
    expect(copied.weeks[1]!.days[0]!.slots[0]!.exerciseId).toBe('bb_back_squat');
    expect(copied.weeks[1]!.days[0]!.slots[0]!.id).not.toBe(
      withSlot.weeks[0]!.days[0]!.slots[0]!.id,
    );
    expect(copyWeek(p, 'nope')).toBe(p);
  });
  it('copyDay appends to the same or another week', () => {
    const p = base();
    const [w1, w2] = p.weeks;
    expect(copyDay(p, w1!.days[0]!.id).weeks[0]!.days).toHaveLength(4);
    const other = copyDay(p, w1!.days[0]!.id, w2!.id);
    expect(other.weeks[1]!.days.map((d) => d.index)).toEqual([1, 2, 3, 4]);
    expect(copyDay(p, 'nope')).toBe(p);
  });
  it('cloneDay keeps supersets together under a new group id', () => {
    const day = { id: 'd', index: 1, name: '', slots: slots(['g', 'g', null]) };
    const c = cloneDay(day, counter('n'));
    expect(c.slots[0]!.supersetGroup).toBe(c.slots[1]!.supersetGroup);
    expect(c.slots[0]!.supersetGroup).not.toBe('g');
    expect(c.slots[2]!.supersetGroup).toBeNull();
  });
  it('copyProgram can make a template or a copy for another trainee', () => {
    const p = { ...base(), startDate: '2026-12-07' };
    const tpl = copyProgram(p, { traineeId: 't1', isTemplate: true });
    expect(tpl).toMatchObject({
      traineeId: null,
      isTemplate: true,
      startDate: null,
      name: '八週增肌',
    });
    const other = copyProgram(p, { traineeId: 't2', isTemplate: false, name: '副本' });
    expect(other).toMatchObject({ traineeId: 't2', startDate: '2026-12-07', name: '副本' });
    expect(other.id).not.toBe(p.id);
  });
});

describe('structure edits', () => {
  it('adds and removes weeks and days with renumbering', () => {
    let p: ProgramDraft = base();
    p = addWeek(p);
    expect(p.weeks[2]!.days).toHaveLength(3);
    p = addDay(p, p.weeks[0]!.id);
    expect(p.weeks[0]!.days[3]!.index).toBe(4);
    p = removeDay(p, p.weeks[0]!.days[0]!.id);
    expect(p.weeks[0]!.days.map((d) => d.index)).toEqual([1, 2, 3]);
    p = removeWeek(p, p.weeks[0]!.id);
    expect(p.weeks.map((w) => w.index)).toEqual([1, 2]);
    const empty = addWeek<ProgramDraft>({ ...p, weeks: [] }, counter());
    expect(empty.weeks[0]!.days).toHaveLength(1);
  });
  it('moveItem ignores out-of-range moves', () => {
    const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
    expect(moveItem(items, 'c', -1).map((x) => x.id)).toEqual(['a', 'c', 'b']);
    expect(moveItem(items, 'a', -1).map((x) => x.id)).toEqual(['a', 'b', 'c']);
    expect(moveItem(items, 'x', 1)).toEqual(items);
  });
  it('renumberSets and normalizeSlots fix indexes and lone groups', () => {
    expect(renumberSets([newSet(3), newSet(1)]).map((s) => s.index)).toEqual([1, 2]);
    const n = normalizeSlots(slots(['g', null, 'h', 'h']).reverse());
    expect(n.map((s) => s.order)).toEqual([1, 2, 3, 4]);
    expect(n.map((s) => s.supersetGroup)).toEqual(['h', 'h', null, null]);
    const kept = slots([null]);
    expect(normalizeSlots(kept)[0]).toBe(kept[0]);
  });
});

describe('supersets', () => {
  it('links and unlinks neighbours', () => {
    let s = linkWithNext(slots([null, null, null]), 's0');
    expect(s.map((x) => x.supersetGroup)).toEqual(['s0', 's0', null]);
    s = linkWithNext(s, 's1');
    expect(s.map((x) => x.supersetGroup)).toEqual(['s0', 's0', 's0']);
    s = unlinkFromNext(s, 's0');
    expect(s.map((x) => x.supersetGroup)).toEqual([null, 's1', 's1']);
    expect(linkWithNext(s, 's2')).toEqual(s);
    expect(unlinkFromNext(s, 's0')).toEqual(s);
    expect(unlinkFromNext(s, 'x')).toEqual(s);
  });
  it('merges the next slot whole group when linking', () => {
    const s = linkWithNext(slots([null, 'g', 'g']), 's0');
    expect(s.map((x) => x.supersetGroup)).toEqual(['s0', 's0', 's0']);
  });
  it('labels single slots with a letter and supersets with numbers', () => {
    const labels = slotLabels(slots([null, 'g', 'g', 'g', 'h', 'h', null]));
    expect([...labels.values()]).toEqual(['A', 'B1', 'B2', 'B3', 'C1', 'C2', 'D']);
  });
});

describe('nextDay', () => {
  it('finds the first day without a finished session', () => {
    const p = base();
    const d = (w: number, i: number) => p.weeks[w]!.days[i]!;
    const done = (dayId: string, status: 'completed' | 'skipped' | 'in_progress', extra = {}) =>
      makeSession('t1', '2026-11-01', [], { programId: p.id, dayId, status, ...extra });
    expect(nextDay(p, [])).toMatchObject({ weekIndex: 1, dayIndex: 1 });
    const sessions = [
      done(d(0, 0).id, 'completed'),
      done(d(0, 1).id, 'skipped'),
      done(d(0, 2).id, 'in_progress'),
      done(d(0, 2).id, 'completed', { deletedAt: T0 }),
      done(d(0, 2).id, 'completed', { programId: 'other' }),
    ];
    const pos = nextDay(p, sessions)!;
    expect(positionLabel(pos)).toBe('W1D3');
    const all = p.weeks.flatMap((w) => w.days).map((day) => done(day.id, 'completed'));
    expect(nextDay(p, all)).toBeNull();
  });
});

describe('reps range', () => {
  it('parses fixed values and ranges', () => {
    expect(parseRepsRange(' 8 ')).toEqual({ min: 8, max: 8 });
    expect(parseRepsRange('8-10')).toEqual({ min: 8, max: 10 });
    expect(parseRepsRange('８～１０')).toEqual({ min: 8, max: 10 });
    expect(parseRepsRange('')).toBeNull();
    expect(parseRepsRange('10-8')).toBeUndefined();
    expect(parseRepsRange('abc')).toBeUndefined();
  });
  it('formats ranges', () => {
    expect(formatRepsRange({ min: 5, max: 5 })).toBe('5');
    expect(formatRepsRange({ min: 8, max: 12 })).toBe('8-12');
    expect(formatRepsRange(null)).toBe('');
  });
});

describe('slot defaults and bulk rest', () => {
  it('applies intensity, load mode, and rest across all sets of a slot', () => {
    const slot = {
      ...newSlot(1, 'bb_back_squat'),
      sets: [newSet(1, 'warmup'), newSet(2, 'working')],
    };

    const withRpe = applySlotIntensity(slot, 'rpe');
    expect(withRpe.sets[0]!.target.rpe).toBeNull();
    expect(withRpe.sets[1]!.target.rpe).toBe(8);
    expect(applySlotIntensity(withRpe, 'rpe').sets[1]!.target.rpe).toBe(8);

    const withRir = applySlotIntensity(withRpe, 'rir');
    expect(withRir.sets[0]!.target.rir).toBeNull();
    expect(withRir.sets[1]!.target).toMatchObject({ rpe: null, rir: 2 });
    expect(applySlotIntensity(withRir, 'rir').sets[1]!.target.rir).toBe(2);

    const clearedInt = applySlotIntensity(withRir, 'none');
    expect(clearedInt.sets[1]!.target).toMatchObject({ rpe: null, rir: null });

    const withPct = applySlotLoadMode(slot, 'pct');
    expect(withPct.sets[0]!.target.pct1RM).toBeNull();
    expect(withPct.sets[1]!.target.pct1RM).toBe(75);
    expect(applySlotLoadMode(withPct, 'pct').sets[1]!.target.pct1RM).toBe(75);

    const withKgLoad = {
      ...withPct,
      sets: withPct.sets.map((s) => ({
        ...s,
        target: { ...s.target, load: { value: 60, unit: 'kg' as const } },
      })),
    };
    const switchedLb = applySlotLoadMode(withKgLoad, 'lb');
    expect(switchedLb.sets[1]!.target).toMatchObject({
      pct1RM: null,
      load: { value: 60, unit: 'lb' },
    });
    expect(applySlotLoadMode(slot, 'kg').sets[1]!.target.load).toBeNull();
    expect(applySlotLoadMode(switchedLb, 'none').sets[1]!.target).toMatchObject({
      load: null,
      pct1RM: null,
    });

    expect(applySlotRest(slot, 120).sets.every((s) => s.target.restSec === 120)).toBe(true);
    expect(applySlotRest(slot, null).sets.every((s) => s.target.restSec === null)).toBe(true);
  });

  it('applies bulk rest to a single day or the entire program with optional isolation override', () => {
    let p = createProgram({ name: 'P', weeks: 2, daysPerWeek: 2, traineeId: 't1' });
    const d1 = p.weeks[0]!.days[0]!.id;
    const d2 = p.weeks[0]!.days[1]!.id;
    const w2d1 = p.weeks[1]!.days[0]!.id;
    p = updateDay(p, d1, (d) => ({
      ...d,
      slots: [newSlot(1, 'bb_back_squat'), newSlot(2, 'db_lateral_raise')],
    }));
    p = updateDay(p, d2, (d) => ({ ...d, slots: [newSlot(1, 'bb_bench_press')] }));
    p = updateDay(p, w2d1, (d) => ({ ...d, slots: [newSlot(1, 'bb_deadlift')] }));

    const isIsolation = (id: string) => id === 'db_lateral_raise';

    const dayOnly = applyBulkRest(p, {
      restSec: 120,
      scope: 'day',
      dayId: d1,
      isolationRestSec: 60,
      isIsolation,
    });
    expect(dayOnly.weeks[0]!.days[0]!.slots[0]!.sets[0]!.target.restSec).toBe(120);
    expect(dayOnly.weeks[0]!.days[0]!.slots[1]!.sets[0]!.target.restSec).toBe(60);
    expect(dayOnly.weeks[0]!.days[1]!.slots[0]!.sets[0]!.target.restSec).toBeNull();
    expect(dayOnly.weeks[1]!.days[0]!.slots[0]!.sets[0]!.target.restSec).toBeNull();

    const wholeProgram = applyBulkRest(p, {
      restSec: 180,
      scope: 'program',
      isolationRestSec: null,
      isIsolation,
    });
    expect(wholeProgram.weeks[0]!.days[0]!.slots[0]!.sets[0]!.target.restSec).toBe(180);
    expect(wholeProgram.weeks[0]!.days[0]!.slots[1]!.sets[0]!.target.restSec).toBe(180);
    expect(wholeProgram.weeks[0]!.days[1]!.slots[0]!.sets[0]!.target.restSec).toBe(180);
    expect(wholeProgram.weeks[1]!.days[0]!.slots[0]!.sets[0]!.target.restSec).toBe(180);
  });
});
