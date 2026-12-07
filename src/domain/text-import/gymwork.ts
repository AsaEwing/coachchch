// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import {
  extractEquipmentHint,
  formatValidIsoDate,
  IGNORE_LINE_RE,
  looksLikeSetLine,
  parseWeightAndReps,
  splitLines,
} from './common';
import type { ParsedExercise, ParsedWorkout, WorkoutParser } from './types';

const DETECT_RE = /#짐워크/;
const BRACKET_TITLE_RE = /^\[(.+)\]$/;
const DATE_RE = /(\d{4})\s*年\s*(\d{1,2})\s*月\s*(\d{1,2})\s*日/;
const DURATION_ZH_RE = /^(?:(\d+)\s*小時)?\s*(?:(\d+)\s*分(?:鐘)?)?$/;

function parseDurationMin(line: string): number | undefined {
  if (!/(?:小時|分)/.test(line)) return undefined;
  const match = DURATION_ZH_RE.exec(line);
  if (!match) return undefined;
  const hours = match[1] ? Number(match[1]) : 0;
  const mins = match[2] ? Number(match[2]) : 0;
  const total = hours * 60 + mins;
  return total > 0 ? total : undefined;
}

export const gymworkParser: WorkoutParser = {
  source: 'gymwork',
  detect(text: string): boolean {
    return DETECT_RE.test(text);
  },
  parse(text: string): ParsedWorkout {
    let title = '';
    let date: string | undefined;
    let durationMin: number | undefined;
    const rawExercises: ParsedExercise[] = [];
    const unparsedLines: string[] = [];
    let current: ParsedExercise | null = null;

    for (const line of splitLines(text)) {
      if (!line || IGNORE_LINE_RE.test(line)) continue;

      if (!title) {
        const bracketed = BRACKET_TITLE_RE.exec(line);
        title = (bracketed ? bracketed[1]! : line).trim();
        continue;
      }

      if (!date && rawExercises.length === 0) {
        const d = DATE_RE.exec(line);
        if (d) {
          date = formatValidIsoDate(Number(d[1]), Number(d[2]), Number(d[3]));
          continue;
        }
      }

      if (durationMin === undefined && rawExercises.length === 0) {
        const parsedDur = parseDurationMin(line);
        if (parsedDur !== undefined) {
          durationMin = parsedDur;
          continue;
        }
      }

      const set = parseWeightAndReps(line);
      if (set) {
        if (current) {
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
      source: 'gymwork',
      title,
      ...(date ? { date } : {}),
      ...(durationMin !== undefined ? { durationMin } : {}),
      exercises: rawExercises.filter((e) => e.sets.length > 0),
      unparsedLines,
    };
  },
};
