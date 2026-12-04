// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Plain-text summary with YAML front matter that an AI can read without
// further explanation (§8.2 a).
import { bodyweightKgFor, setE1rm, type E1rmOptions } from '../domain/e1rm';
import { nextDay, positionLabel } from '../domain/program-ops';
import { exerciseHistory } from '../domain/progress';
import type { Program } from '../domain/schema/program';
import type { LoggedSet, Session } from '../domain/schema/session';
import type { Trainee } from '../domain/schema/trainee';
import { latestBodyweight } from '../domain/trainee-ops';
import { toKg, type Weight } from '../domain/units';
import type { ExerciseLabels } from './csv';
import type { Translate } from './schedule';

export const AI_FORMAT = 'coachchch-ai-export';
const TREND_POINTS = 8;

const one = (n: number) => String(Math.round(n * 10) / 10);
const weight = (w: Weight) => `${w.value} ${w.unit}`;
/** YAML scalar: JSON strings are valid YAML and keep CJK and quotes safe. */
const yaml = (v: string | number | null | undefined) =>
  v === null || v === undefined ? 'null' : typeof v === 'number' ? String(v) : JSON.stringify(v);
const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\s*\n\s*/g, ' ');
const row = (cells: readonly string[]) => `| ${cells.map(cell).join(' | ')} |`;

function performance(p: LoggedSet['actual'] | null): string {
  if (!p) return '—';
  const parts: string[] = [];
  if (p.reps !== null && p.load) parts.push(`${p.reps} × ${weight(p.load)}`);
  else if (p.reps !== null) parts.push(String(p.reps));
  else if (p.load) parts.push(weight(p.load));
  if (p.durationSec != null) parts.push(`${p.durationSec} s`);
  if (p.distance) parts.push(`${p.distance.value} ${p.distance.unit}`);
  return parts.join(', ') || '—';
}

export interface AiExportArgs {
  t: Translate;
  trainee: Trainee;
  sessions: readonly Session[];
  programs: readonly Program[];
  exercise: (id: string) => ExerciseLabels | undefined;
  options: E1rmOptions;
  displayUnit: 'kg' | 'lb';
  exportedAt: string;
  /** Inclusive ISO date range; open ends mean "all". */
  from?: string;
  to?: string;
}

export function toAiMarkdown(args: AiExportArgs): string {
  const { t, trainee, options } = args;
  const nameOf = (id: string) => {
    const info = args.exercise(id);
    return [info?.zh, info?.en].filter(Boolean).join(' ') || id;
  };
  const sessions = args.sessions
    .filter(
      (s) =>
        !s.deletedAt &&
        s.traineeId === trainee.id &&
        s.status !== 'planned' &&
        (!args.from || s.date >= args.from) &&
        (!args.to || s.date <= args.to),
    )
    .sort((a, b) => a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt));
  const bw = latestBodyweight(trainee);
  const formula = `${options.formula}${options.useRpe ? '_rpe_adjusted' : ''}`;

  const out: string[] = [
    '---',
    `format: ${AI_FORMAT}`,
    'schema_version: 1',
    `exported_at: ${args.exportedAt}`,
    `units: { display: ${args.displayUnit}, note: "loads are recorded in their original unit (kg or lb) as shown in each row; e1RM is in kg" }`,
    `e1rm_formula: ${formula}`,
    `trainee: { nickname: ${yaml(trainee.nickname)}, sex: ${yaml(trainee.sex)}, birth_year: ${yaml(trainee.birthYear)}, height_cm: ${yaml(trainee.heightCm)}, bodyweight_kg: ${bw ? one(toKg(bw.weight)) : 'null'} }`,
    '---',
    '',
  ];
  const first = sessions[0]?.date;
  const last = sessions[sessions.length - 1]?.date;
  out.push(
    `# ${t('export.md.title', { name: trainee.nickname, range: first ? `${first} ~ ${last}` : '—' })}`,
    '',
  );

  // Current programs with progress, e.g. "8 週增肌（W5D1 / W8D3）".
  const programs = args.programs.filter((p) => p.traineeId === trainee.id && !p.isTemplate);
  for (const p of programs) {
    const next = nextDay(p, args.sessions);
    const lastWeek = p.weeks[p.weeks.length - 1];
    const lastDay = lastWeek?.days[lastWeek.days.length - 1];
    const total =
      lastWeek && lastDay
        ? positionLabel({ weekIndex: lastWeek.index, dayIndex: lastDay.index })
        : '—';
    const progress = next ? `${positionLabel(next)} / ${total}` : t('export.md.programDone');
    out.push(`## ${t('export.md.program', { name: p.name, progress })}`, '');
  }

  const positions = new Map<string, string>();
  for (const p of programs)
    for (const w of p.weeks)
      for (const d of w.days)
        positions.set(
          d.id,
          `${positionLabel({ weekIndex: w.index, dayIndex: d.index })}${d.name ? ` ${d.name}` : ''}`,
        );

  for (const s of sessions) {
    const where = s.dayId ? positions.get(s.dayId) : undefined;
    const status = s.status === 'completed' ? '' : `，${t(`progress.status.${s.status}`)}`;
    out.push(`## ${s.date}（${where ?? t('session.free')}${status}）`);
    if (s.bodyweight) out.push('', `${t('trainee.bodyweight')}: ${weight(s.bodyweight)}`);
    out.push(
      '',
      row([
        t('export.md.exercise'),
        t('export.md.set'),
        t('export.md.target'),
        t('export.md.actual'),
        'RPE',
        'e1RM (kg)',
      ]),
      '|---|---|---|---|---|---|',
    );
    const bodyweightKg = bodyweightKgFor(s, trainee);
    for (const entry of s.entries) {
      const loadType = args.exercise(entry.exerciseId)?.loadType ?? 'load';
      entry.sets.forEach((set, i) => {
        const target = set.target
          ? `${performance(set.target)}${set.target.rpe !== null ? ` @${set.target.rpe}` : ''}`
          : '—';
        const actual = set.completed ? performance(set.actual) : t('export.md.notDone');
        const e = setE1rm(set, { loadType, bodyweightKg }, options);
        const type = set.type === 'working' ? '' : ` (${set.type})`;
        out.push(
          row([
            nameOf(entry.exerciseId),
            `${i + 1}${type}`,
            target,
            actual,
            set.completed && set.actual.rpe !== null ? String(set.actual.rpe) : '',
            e ? `${e.lowConfidence ? '≈' : ''}${one(e.kg)}` : '',
          ]),
        );
      });
    }
    if (s.note.trim()) out.push('', `${t('session.note')}: ${s.note.trim()}`);
    out.push('');
  }

  // e1RM trend: last points per exercise over the most recent dates.
  const exerciseIds = [...new Set(sessions.flatMap((s) => s.entries.map((e) => e.exerciseId)))];
  const trends = exerciseIds
    .map((id) => ({
      id,
      points: exerciseHistory(sessions, trainee, id, args.exercise(id)?.loadType ?? 'load', options)
        .filter((p) => p.e1rmKg !== null)
        .slice(-TREND_POINTS),
    }))
    .filter((x) => x.points.length > 0);
  if (trends.length > 0) {
    const dates = [...new Set(trends.flatMap((x) => x.points.map((p) => p.date)))]
      .sort()
      .slice(-TREND_POINTS);
    out.push(
      `## ${t('export.md.trend')}`,
      '',
      row([t('export.md.exercise'), ...dates.map((d) => d.slice(5).replace('-', '/'))]),
      `|---|${dates.map(() => '---|').join('')}`,
    );
    // Exercises last trained before these dates would only have blank cells.
    for (const x of trends.filter((x) => x.points.some((p) => dates.includes(p.date)))) {
      const byDate = new Map<string, number>();
      for (const p of x.points) byDate.set(p.date, Math.max(byDate.get(p.date) ?? 0, p.e1rmKg!));
      out.push(
        row([nameOf(x.id), ...dates.map((d) => (byDate.has(d) ? one(byDate.get(d)!) : ''))]),
      );
    }
    out.push('');
  }
  return out.join('\n');
}
