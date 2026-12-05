// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Pure editing operations on programs (§5.3). Every function returns new objects.
import { uuidv7 } from './ids';
import type { Program, ProgramDay, ProgramWeek, PlannedSet, SetType, Slot } from './schema/program';
import type { Session } from './schema/session';

export type IdGen = () => string;
/** A program without repository-stamped timestamps. */
export type ProgramDraft = Omit<Program, 'createdAt' | 'updatedAt'>;

export function newSet(index: number, type: SetType = 'working', id: IdGen = uuidv7): PlannedSet {
  return {
    id: id(),
    index,
    type,
    target: {
      reps: null,
      load: null,
      pct1RM: null,
      rpe: null,
      rir: null,
      restSec: null,
      note: '',
    },
  };
}

export function newSlot(order: number, exerciseId: string, id: IdGen = uuidv7): Slot {
  return {
    id: id(),
    order,
    exerciseId,
    supersetGroup: null,
    equipmentProfileId: null,
    note: '',
    sets: [newSet(1, 'working', id)],
  };
}

function newDay(index: number, id: IdGen): ProgramDay {
  return { id: id(), index, name: '', slots: [] };
}

export function createProgram(
  args: {
    name: string;
    weeks: number;
    daysPerWeek: number;
    startDate?: string | null;
    traineeId: string | null;
    isTemplate?: boolean;
  },
  id: IdGen = uuidv7,
): ProgramDraft {
  return {
    id: id(),
    traineeId: args.traineeId,
    isTemplate: args.isTemplate ?? false,
    name: args.name,
    startDate: args.startDate ?? null,
    weeks: Array.from({ length: args.weeks }, (_, w) => ({
      id: id(),
      index: w + 1,
      note: '',
      days: Array.from({ length: args.daysPerWeek }, (_, d) => newDay(d + 1, id)),
    })),
  };
}

// --- deep copies with fresh ids -------------------------------------------

export function cloneSlot(
  slot: Slot,
  id: IdGen = uuidv7,
  groupMap = new Map<string, string>(),
): Slot {
  let supersetGroup = slot.supersetGroup;
  if (supersetGroup !== null) {
    if (!groupMap.has(supersetGroup)) groupMap.set(supersetGroup, id());
    supersetGroup = groupMap.get(supersetGroup)!;
  }
  return {
    ...slot,
    id: id(),
    supersetGroup,
    sets: slot.sets.map((s) => ({ ...s, id: id(), target: structuredClone(s.target) })),
  };
}

export function cloneDay(day: ProgramDay, id: IdGen = uuidv7): ProgramDay {
  const groups = new Map<string, string>();
  return { ...day, id: id(), slots: day.slots.map((s) => cloneSlot(s, id, groups)) };
}

export function cloneWeek(week: ProgramWeek, id: IdGen = uuidv7): ProgramWeek {
  return { ...week, id: id(), days: week.days.map((d) => cloneDay(d, id)) };
}

function renumber<T extends { index: number }>(items: T[]): T[] {
  return items.map((item, i) => (item.index === i + 1 ? item : { ...item, index: i + 1 }));
}

/** Insert a copy of a week right after it. */
export function copyWeek<P extends ProgramDraft>(
  program: P,
  weekId: string,
  id: IdGen = uuidv7,
): P {
  const i = program.weeks.findIndex((w) => w.id === weekId);
  if (i === -1) return program;
  const weeks = [...program.weeks];
  weeks.splice(i + 1, 0, cloneWeek(program.weeks[i]!, id));
  return { ...program, weeks: renumber(weeks) };
}

/** Append a copy of a day to the target week (default: the same week). */
export function copyDay<P extends ProgramDraft>(
  program: P,
  dayId: string,
  targetWeekId?: string,
  id: IdGen = uuidv7,
): P {
  const source = program.weeks.flatMap((w) => w.days).find((d) => d.id === dayId);
  if (!source) return program;
  const target = targetWeekId ?? program.weeks.find((w) => w.days.includes(source))!.id;
  return {
    ...program,
    weeks: program.weeks.map((w) =>
      w.id === target ? { ...w, days: renumber([...w.days, cloneDay(source, id)]) } : w,
    ),
  };
}

/** A copy of the whole program for a trainee, or as a template (traineeId null). */
export function copyProgram(
  program: ProgramDraft,
  args: { traineeId: string | null; isTemplate: boolean; name?: string },
  id: IdGen = uuidv7,
): ProgramDraft {
  return {
    id: id(),
    traineeId: args.isTemplate ? null : args.traineeId,
    isTemplate: args.isTemplate,
    name: args.name ?? program.name,
    startDate: args.isTemplate ? null : program.startDate,
    weeks: program.weeks.map((w) => cloneWeek(w, id)),
  };
}

// --- targeted updates -----------------------------------------------------

export function updateWeek<P extends ProgramDraft>(
  program: P,
  weekId: string,
  fn: (week: ProgramWeek) => ProgramWeek,
): P {
  return { ...program, weeks: program.weeks.map((w) => (w.id === weekId ? fn(w) : w)) };
}

export function updateDay<P extends ProgramDraft>(
  program: P,
  dayId: string,
  fn: (day: ProgramDay) => ProgramDay,
): P {
  return {
    ...program,
    weeks: program.weeks.map((w) =>
      w.days.some((d) => d.id === dayId)
        ? { ...w, days: w.days.map((d) => (d.id === dayId ? fn(d) : d)) }
        : w,
    ),
  };
}

export function removeWeek<P extends ProgramDraft>(program: P, weekId: string): P {
  return { ...program, weeks: renumber(program.weeks.filter((w) => w.id !== weekId)) };
}

export function removeDay<P extends ProgramDraft>(program: P, dayId: string): P {
  return {
    ...program,
    weeks: program.weeks.map((w) => ({
      ...w,
      days: renumber(w.days.filter((d) => d.id !== dayId)),
    })),
  };
}

export function addWeek<P extends ProgramDraft>(program: P, id: IdGen = uuidv7): P {
  const days = program.weeks.at(-1)?.days.length ?? 1;
  const week: ProgramWeek = {
    id: id(),
    index: program.weeks.length + 1,
    note: '',
    days: Array.from({ length: days }, (_, d) => newDay(d + 1, id)),
  };
  return { ...program, weeks: [...program.weeks, week] };
}

export function addDay<P extends ProgramDraft>(program: P, weekId: string, id: IdGen = uuidv7): P {
  return updateWeek(program, weekId, (w) => ({
    ...w,
    days: [...w.days, newDay(w.days.length + 1, id)],
  }));
}

/** Move an item up (delta −1) or down (+1); out-of-range moves are ignored. */
export function moveItem<T extends { id: string }>(
  items: readonly T[],
  itemId: string,
  delta: number,
): T[] {
  const from = items.findIndex((x) => x.id === itemId);
  const to = from + delta;
  if (from === -1 || to < 0 || to >= items.length) return [...items];
  const next = [...items];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item!);
  return next;
}

/** Renumber slot `order` (1-based) and drop superset groups left with one member. */
export function normalizeSlots(slots: readonly Slot[]): Slot[] {
  const counts = new Map<string, number>();
  for (const s of slots)
    if (s.supersetGroup) counts.set(s.supersetGroup, (counts.get(s.supersetGroup) ?? 0) + 1);
  return slots.map((s, i) => {
    const lone = s.supersetGroup !== null && counts.get(s.supersetGroup) === 1;
    if (s.order === i + 1 && !lone) return s;
    return { ...s, order: i + 1, supersetGroup: lone ? null : s.supersetGroup };
  });
}

export function renumberSets(sets: readonly PlannedSet[]): PlannedSet[] {
  return renumber([...sets]);
}

/** Join a slot with the next one into the same superset (§5.3 PG-6). */
export function linkWithNext(slots: readonly Slot[], slotId: string): Slot[] {
  const i = slots.findIndex((s) => s.id === slotId);
  const next = slots[i + 1];
  if (i === -1 || !next) return [...slots];
  const group = slots[i]!.supersetGroup ?? slots[i]!.id;
  const old = next.supersetGroup;
  return normalizeSlots(
    slots.map((s, j) =>
      j === i || j === i + 1 || (old !== null && s.supersetGroup === old)
        ? { ...s, supersetGroup: group }
        : s,
    ),
  );
}

/** Split the superset between a slot and the next one. */
export function unlinkFromNext(slots: readonly Slot[], slotId: string): Slot[] {
  const i = slots.findIndex((s) => s.id === slotId);
  const group = slots[i]?.supersetGroup;
  if (i === -1 || !group || slots[i + 1]?.supersetGroup !== group) return [...slots];
  const newGroup = slots[i + 1]!.id;
  return normalizeSlots(
    slots.map((s, j) =>
      j > i && s.supersetGroup === group ? { ...s, supersetGroup: newGroup } : s,
    ),
  );
}

/** Display labels: single slots get a letter (A), supersets share one (B1, B2). */
export function slotLabels(
  slots: readonly Pick<Slot, 'id' | 'supersetGroup'>[],
): Map<string, string> {
  const labels = new Map<string, string>();
  let letter = -1;
  let n = 0;
  slots.forEach((s, i) => {
    const prev = slots[i - 1];
    const sameGroup = s.supersetGroup !== null && prev?.supersetGroup === s.supersetGroup;
    if (sameGroup) {
      n += 1;
    } else {
      letter += 1;
      n = 1;
    }
    const inGroup =
      s.supersetGroup !== null && (sameGroup || slots[i + 1]?.supersetGroup === s.supersetGroup);
    labels.set(s.id, String.fromCharCode(65 + (letter % 26)) + (inGroup ? String(n) : ''));
  });
  return labels;
}

export interface ProgramPosition {
  weekIndex: number;
  dayIndex: number;
  weekId: string;
  dayId: string;
}

/** The first day without a completed or skipped session (§5.1 ST-3), or null when all are done. */
export function nextDay(
  program: ProgramDraft,
  sessions: readonly Session[],
): ProgramPosition | null {
  const done = new Set(
    sessions
      .filter(
        (s) =>
          !s.deletedAt &&
          s.programId === program.id &&
          (s.status === 'completed' || s.status === 'skipped'),
      )
      .map((s) => s.dayId),
  );
  for (const w of program.weeks) {
    for (const d of w.days) {
      if (!done.has(d.id))
        return { weekIndex: w.index, dayIndex: d.index, weekId: w.id, dayId: d.id };
    }
  }
  return null;
}

export const positionLabel = (p: { weekIndex: number; dayIndex: number }) =>
  `W${p.weekIndex}D${p.dayIndex}`;

export type RepsRange = { min: number; max: number };

/** "8" → 8–8, "8-10" / "8～10" → 8–10, "" → null; anything else → undefined (invalid). */
export function parseRepsRange(text: string): RepsRange | null | undefined {
  const s = text.normalize('NFKC').trim();
  if (s === '') return null;
  const m = /^(\d{1,3})(?:\s*[-~–]\s*(\d{1,3}))?$/.exec(s);
  if (!m) return undefined;
  const min = Number(m[1]);
  const max = m[2] === undefined ? min : Number(m[2]);
  return min <= max ? { min, max } : undefined;
}

export function formatRepsRange(reps: RepsRange | null): string {
  if (!reps) return '';
  return reps.min === reps.max ? String(reps.min) : `${reps.min}-${reps.max}`;
}

export type SlotLoadMode = 'none' | 'kg' | 'lb' | 'pct';
export type SlotIntensityMode = 'none' | 'rpe' | 'rir';

/** Apply a slot-level intensity mode across all sets (warm-up sets stay unrated). */
export function applySlotIntensity(slot: Slot, mode: SlotIntensityMode): Slot {
  return {
    ...slot,
    sets: slot.sets.map((s) => {
      if (mode === 'none' || s.type === 'warmup') {
        return { ...s, target: { ...s.target, rpe: null, rir: null } };
      }
      if (mode === 'rpe') {
        return { ...s, target: { ...s.target, rir: null, rpe: s.target.rpe ?? 8 } };
      }
      return { ...s, target: { ...s.target, rpe: null, rir: s.target.rir ?? 2 } };
    }),
  };
}

/** Apply a slot-level load mode across all sets (warm-up sets clear %1RM). */
export function applySlotLoadMode(slot: Slot, mode: SlotLoadMode): Slot {
  return {
    ...slot,
    sets: slot.sets.map((s) => {
      if (mode === 'none') {
        return { ...s, target: { ...s.target, load: null, pct1RM: null } };
      }
      if (mode === 'pct') {
        return {
          ...s,
          target: {
            ...s.target,
            load: null,
            pct1RM: s.type === 'warmup' ? null : (s.target.pct1RM ?? 75),
          },
        };
      }
      return {
        ...s,
        target: {
          ...s.target,
          pct1RM: null,
          load: s.target.load ? { ...s.target.load, unit: mode } : null,
        },
      };
    }),
  };
}

/** Apply a slot-level rest duration across all sets in the slot. */
export function applySlotRest(slot: Slot, restSec: number | null): Slot {
  const value = restSec === null ? null : Math.max(0, Math.round(restSec));
  return {
    ...slot,
    sets: slot.sets.map((s) => ({ ...s, target: { ...s.target, restSec: value } })),
  };
}

/** Bulk-apply rest seconds to one training day or the whole program, with optional isolation override. */
export function applyBulkRest<P extends ProgramDraft>(
  program: P,
  args: {
    restSec: number;
    scope: 'day' | 'program';
    dayId?: string;
    isolationRestSec?: number | null;
    isIsolation: (exerciseId: string) => boolean;
  },
): P {
  const mainRest = Math.max(0, Math.round(args.restSec));
  const isoRest =
    args.isolationRestSec != null ? Math.max(0, Math.round(args.isolationRestSec)) : null;

  const updateSlots = (slots: Slot[]) =>
    slots.map((slot) =>
      applySlotRest(
        slot,
        isoRest !== null && args.isIsolation(slot.exerciseId) ? isoRest : mainRest,
      ),
    );

  return {
    ...program,
    weeks: program.weeks.map((w) => ({
      ...w,
      days: w.days.map((d) =>
        args.scope === 'program' || d.id === args.dayId ? { ...d, slots: updateSlots(d.slots) } : d,
      ),
    })),
  };
}
