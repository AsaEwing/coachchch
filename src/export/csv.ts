// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Training log as CSV, one row per set (§8.2 c).
import { bodyweightKgFor, setE1rm, type E1rmOptions } from '../domain/e1rm';
import type { LoadType } from '../domain/schema/exercise';
import type { PlannedSet, Program } from '../domain/schema/program';
import type { Session } from '../domain/schema/session';
import type { Trainee } from '../domain/schema/trainee';
import { toKg } from '../domain/units';

export const CSV_COLUMNS = [
  'date',
  'trainee',
  'program',
  'week',
  'day',
  'exercise_id',
  'exercise_zh',
  'exercise_en',
  'set_index',
  'set_type',
  'superset',
  'target_reps',
  'target_load',
  'target_unit',
  'target_pct1rm',
  'target_rpe',
  'actual_reps',
  'actual_load',
  'actual_unit',
  'actual_load_kg',
  'actual_rpe',
  'e1rm_kg',
  'completed',
  'note',
] as const;

export interface ExerciseLabels {
  zh: string | null;
  en: string | null;
  loadType: LoadType;
}

type Cell = string | number | boolean | null | undefined;

/** UTF-8 byte order mark: lets Excel detect UTF-8 so CJK text is not garbled. */
export const BOM = String.fromCharCode(0xfeff);
const CRLF = String.fromCharCode(13, 10);

/** Kilograms with at most 2 decimals, so exports stay readable. */
const round2 = (n: number) => Math.round(n * 100) / 100;

/** RFC 4180 quoting, plus a leading ' for text that a spreadsheet would run as a formula. */
export function csvCell(value: Cell): string {
  if (value === null || value === undefined) return '';
  let text = String(value);
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const csvLine = (cells: readonly Cell[]) => cells.map(csvCell).join(',');

/** Map every planned set of the programs to its program position. */
function plannedIndex(programs: readonly Program[]) {
  const map = new Map<string, PlannedSet>();
  const positions = new Map<string, { program: string; week: number; day: number }>();
  for (const p of programs) {
    for (const w of p.weeks) {
      for (const d of w.days) {
        positions.set(d.id, { program: p.name, week: w.index, day: d.index });
        for (const s of d.slots) for (const set of s.sets) map.set(set.id, set);
      }
    }
  }
  return { planned: map, positions };
}

/** All sets of the trainee's sessions, oldest first. UTF-8 BOM so Excel reads CJK correctly. */
export function sessionsToCsv(args: {
  trainee: Trainee;
  sessions: readonly Session[];
  programs: readonly Program[];
  exercise: (id: string) => ExerciseLabels | undefined;
  options: E1rmOptions;
}): string {
  const { trainee, options } = args;
  const { planned, positions } = plannedIndex(args.programs);
  const sessions = args.sessions
    // Planned sessions have not happened yet; the log only holds what was trained (same as §8.2 a).
    .filter((s) => !s.deletedAt && s.traineeId === trainee.id && s.status !== 'planned')
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const lines = [CSV_COLUMNS.join(',')];
  for (const session of sessions) {
    const position = session.dayId ? positions.get(session.dayId) : undefined;
    const bodyweightKg = bodyweightKgFor(session, trainee);
    for (const entry of session.entries) {
      const info = args.exercise(entry.exerciseId);
      const loadType = info?.loadType ?? 'load';
      entry.sets.forEach((set, i) => {
        const target = set.target;
        const pct = set.plannedSetId ? planned.get(set.plannedSetId)?.target.pct1RM : null;
        const load = set.actual.load;
        const e1rm = setE1rm(set, { loadType, bodyweightKg }, options);
        lines.push(
          csvLine([
            session.date,
            trainee.nickname,
            position?.program,
            position?.week,
            position?.day,
            entry.exerciseId,
            info?.zh,
            info?.en,
            i + 1,
            set.type,
            entry.supersetGroup,
            target?.reps,
            target?.load?.value,
            target?.load?.unit,
            pct,
            target?.rpe,
            set.actual.reps,
            load?.value,
            load?.unit,
            load ? round2(toKg(load)) : null,
            set.actual.rpe,
            e1rm ? round2(e1rm.kg) : null,
            set.completed,
            set.note,
          ]),
        );
      });
    }
  }
  return BOM + lines.join(CRLF) + CRLF;
}
