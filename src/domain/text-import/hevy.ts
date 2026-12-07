// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import {
  extractEquipmentHint,
  formatValidIsoDate,
  formatValidTime,
  IGNORE_LINE_RE,
  looksLikeSetLine,
  parseWeightAndReps,
  splitLines,
} from './common';
import type { ParsedExercise, ParsedWorkout, WorkoutParser } from './types';

const DETECT_RE = /@hevyapp|hevy\.com/i;
const DATE_RE = /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:\s+(\d{1,2}):(\d{2}))?$/;
const TIME_TAIL_RE = /(\d{1,2}):(\d{2})\s*$/;
const HEVY_SET_PREFIX_RE = /^(?:組|set)\s*(?:\d+|w|warmup)\s*[:：]\s*(.+)$/i;

function parseHevyDateLine(line: string): { date?: string; startTime?: string } | null {
  const zh = DATE_RE.exec(line);
  if (zh) {
    const date = formatValidIsoDate(Number(zh[1]), Number(zh[2]), Number(zh[3]));
    const timeMatch = TIME_TAIL_RE.exec(line);
    const startTime = timeMatch
      ? formatValidTime(Number(timeMatch[1]), Number(timeMatch[2]))
      : undefined;
    return { date, startTime };
  }
  const iso = ISO_DATE_RE.exec(line);
  if (iso) {
    const date = formatValidIsoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    const startTime =
      iso[4] !== undefined && iso[5] !== undefined
        ? formatValidTime(Number(iso[4]), Number(iso[5]))
        : undefined;
    return { date, startTime };
  }
  return null;
}

export const hevyParser: WorkoutParser = {
  source: 'hevy',
  detect(text: string): boolean {
    return DETECT_RE.test(text);
  },
  parse(text: string): ParsedWorkout {
    let title = '';
    let date: string | undefined;
    let startTime: string | undefined;
    const rawExercises: ParsedExercise[] = [];
    const unparsedLines: string[] = [];
    let current: ParsedExercise | null = null;

    for (const line of splitLines(text)) {
      if (!line || IGNORE_LINE_RE.test(line)) continue;

      if (!title) {
        title = line;
        continue;
      }

      if (!date && rawExercises.length === 0) {
        const dt = parseHevyDateLine(line);
        if (dt) {
          date = dt.date;
          startTime = dt.startTime;
          continue;
        }
      }

      const prefixed = HEVY_SET_PREFIX_RE.exec(line);
      if (prefixed) {
        const set = parseWeightAndReps(prefixed[1]!);
        if (set && current) {
          current.sets.push(set);
        } else {
          unparsedLines.push(line);
        }
        continue;
      }

      if (looksLikeSetLine(line)) {
        unparsedLines.push(line);
        continue;
      }

      const { externalName, equipmentHint } = extractEquipmentHint(line);
      current = {
        externalName,
        ...(equipmentHint ? { equipmentHint } : {}),
        sets: [],
      };
      rawExercises.push(current);
    }

    return {
      source: 'hevy',
      title,
      ...(date ? { date } : {}),
      ...(startTime ? { startTime } : {}),
      exercises: rawExercises.filter((e) => e.sets.length > 0),
      unparsedLines,
    };
  },
};
