// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { ParsedSet } from './types';

/** Lines ignored across all text-import parsers (totals, calories, hashtags, mentions, URLs). */
export const IGNORE_LINE_RE = /^(?:總訓練量|卡路里|total\s*volume|calories|#|@|https?:)/i;

const PAREN_RE = /[（(]([^）)]+)[）)]/;
const PAREN_ALL_RE = /\s*[（(][^）)]*[）)]\s*/g;
const WEIGHT_REPS_RE = /^([\d,]+(?:\.\d+)?)\s*(kg|lbs?)\s*[x×]\s*(\d+)\s*次?$/i;
const SET_HINT_RE = /^(?:組|set)\s*(?:\d+|w|warmup)\s*[:：]/i;
const LIKELY_SET_TOKEN_RE = /(?:kg|lbs?|次|[x×]|組|set|sec|min|秒|分|km|mi|bw|reps?)/i;

export function splitLines(text: string): string[] {
  return text.split(/\r?\n/).map((line) => line.trim());
}

/** Extract optional parenthetical equipment hint while keeping externalName intact. */
export function extractEquipmentHint(rawLine: string): {
  externalName: string;
  equipmentHint?: string;
} {
  const externalName = rawLine.trim();
  const match = PAREN_RE.exec(externalName);
  const hint = match?.[1]?.trim();
  return hint ? { externalName, equipmentHint: hint } : { externalName };
}

/** Remove parenthetical equipment hints when proposing a clean custom exercise name. */
export function cleanCustomExerciseName(externalName: string): string {
  const cleaned = externalName.replace(PAREN_ALL_RE, ' ').replace(/\s+/g, ' ').trim();
  return cleaned || externalName.trim();
}

/** Parse `<weight> <kg|lb|lbs> x <reps>` preserving exact decimals and thousands commas. */
export function parseWeightAndReps(body: string): ParsedSet | null {
  const match = WEIGHT_REPS_RE.exec(body.trim());
  if (!match) return null;
  const rawWeight = match[1]!.replace(/,/g, '');
  const value = Number(rawWeight);
  const reps = Number(match[3]);
  if (!Number.isFinite(value) || value < 0 || !Number.isInteger(reps) || reps <= 0) {
    return null;
  }
  const unit: 'kg' | 'lb' = match[2]!.toLowerCase().startsWith('lb') ? 'lb' : 'kg';
  return { weight: { value, unit }, reps };
}

/** Heuristic for lines that look like a set (including bodyweight/timed/malformed) rather than an exercise title. */
export function looksLikeSetLine(line: string): boolean {
  if (SET_HINT_RE.test(line)) return true;
  return /\d/.test(line) && LIKELY_SET_TOKEN_RE.test(line);
}

/** Validate and format YYYY-MM-DD; returns undefined for impossible calendar dates. */
export function formatValidIsoDate(year: number, month: number, day: number): string | undefined {
  if (month < 1 || month > 12 || day < 1 || day > 31) return undefined;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() + 1 !== month ||
    check.getUTCDate() !== day
  ) {
    return undefined;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

/** Validate and format HH:mm; returns undefined for out-of-range clock values. */
export function formatValidTime(hour: number, minute: number): string | undefined {
  if (hour < 0 || hour > 23 || minute < 0 || minute > 59) return undefined;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}
