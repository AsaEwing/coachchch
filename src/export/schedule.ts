// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Print and image layout of a program (§8.3), independent of the output.
import { formatRepsRange, positionLabel, slotLabels } from '../domain/program-ops';
import type { PlannedSet, Program, ProgramDay, Slot } from '../domain/schema/program';
import type { Weight } from '../domain/units';
import type { MessageKey, Params } from '../i18n';

export type Translate = (key: MessageKey, params?: Params) => string;

export type ScheduleScope =
  { kind: 'program' } | { kind: 'week'; weekId: string } | { kind: 'day'; dayId: string };

/** Consecutive planned sets with the same prescription, e.g. "3 × 8-10". */
export interface ScheduleGroup {
  sets: string;
  load: string;
  effort: string;
  rest: string;
}

export interface ScheduleRow {
  label: string;
  name: string;
  /** The name in the other language, when it differs (§8.2 lists both). */
  altName: string | null;
  superset: boolean;
  groups: ScheduleGroup[];
  note: string;
}

export interface ScheduleDay {
  id: string;
  title: string;
  note: string;
  rows: ScheduleRow[];
}

export interface Schedule {
  title: string;
  /** Trainee, coach and date lines; empty ones are left out. */
  meta: string[];
  days: ScheduleDay[];
}

export interface ScheduleContext {
  t: Translate;
  traineeName: string | null;
  coachName: string | null;
  date: string;
  names: (exerciseId: string) => { name: string; altName: string | null };
  /** The fixed load a %1RM target means today, or null without a 1RM (§5.3 PG-7). */
  pctLoad: (slot: Slot, set: PlannedSet) => Weight | null;
}

const weightText = (w: Weight) => `${w.value} ${w.unit}`;

function groupKey(set: PlannedSet): string {
  const { note: _note, ...target } = set.target;
  return JSON.stringify([set.type, target]);
}

function describe(slot: Slot, set: PlannedSet, count: number, ctx: ScheduleContext): ScheduleGroup {
  const { t } = ctx;
  const target = set.target;
  const amount =
    target.reps !== null
      ? formatRepsRange(target.reps)
      : target.durationSec != null
        ? t('export.seconds', { n: target.durationSec })
        : target.distance
          ? `${target.distance.value} ${target.distance.unit}`
          : '—';
  const type = set.type === 'working' ? '' : `${t(`set.type.${set.type}`)} `;
  let load = '';
  if (target.load) load = weightText(target.load);
  else if (target.pct1RM !== null) {
    const converted = ctx.pctLoad(slot, set);
    load = converted ? `${target.pct1RM}%（≈ ${weightText(converted)}）` : `${target.pct1RM}%`;
  }
  const effort =
    target.rpe !== null ? `RPE ${target.rpe}` : target.rir !== null ? `RIR ${target.rir}` : '';
  const rest = target.restSec !== null ? t('export.seconds', { n: target.restSec }) : '';
  return { sets: `${type}${count} × ${amount}`, load, effort, rest };
}

function slotRow(slot: Slot, label: string, ctx: ScheduleContext): ScheduleRow {
  const groups: ScheduleGroup[] = [];
  let i = 0;
  while (i < slot.sets.length) {
    const first = slot.sets[i]!;
    let j = i + 1;
    while (j < slot.sets.length && groupKey(slot.sets[j]!) === groupKey(first)) j += 1;
    groups.push(describe(slot, first, j - i, ctx));
    i = j;
  }
  const notes = [slot.note, ...slot.sets.map((s) => s.target.note)].filter((n) => n.trim());
  return {
    label,
    ...ctx.names(slot.exerciseId),
    superset: slot.supersetGroup !== null,
    groups,
    note: [...new Set(notes)].join('；'),
  };
}

function dayOf(weekIndex: number, day: ProgramDay, ctx: ScheduleContext): ScheduleDay {
  const labels = slotLabels(day.slots);
  return {
    id: day.id,
    title: `${positionLabel({ weekIndex, dayIndex: day.index })}${day.name ? ` ${day.name}` : ''}`,
    note: '',
    rows: day.slots.map((s) => slotRow(s, labels.get(s.id)!, ctx)),
  };
}

/** The days of a program in scope, laid out for printing or an image. */
export function buildSchedule(
  program: Pick<Program, 'name' | 'weeks'>,
  scope: ScheduleScope,
  ctx: ScheduleContext,
): Schedule {
  const days: ScheduleDay[] = [];
  for (const week of program.weeks) {
    if (scope.kind === 'week' && week.id !== scope.weekId) continue;
    week.days.forEach((day, i) => {
      if (scope.kind === 'day' && day.id !== scope.dayId) return;
      const d = dayOf(week.index, day, ctx);
      // The week note is printed once, above the first day of the week.
      if (i === 0 || scope.kind === 'day') d.note = week.note.trim();
      days.push(d);
    });
  }
  const meta = [
    ctx.traineeName ? ctx.t('export.trainee', { name: ctx.traineeName }) : '',
    ctx.coachName ? ctx.t('export.coach', { name: ctx.coachName }) : '',
    ctx.t('export.date', { date: ctx.date }),
  ].filter(Boolean);
  return { title: program.name, meta, days };
}
