// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { ImportSource } from '../schema/import-alias';
import { gymworkParser } from './gymwork';
import { hevyParser } from './hevy';
import type { ParsedWorkout, WorkoutParser } from './types';

/** Registered share-text parsers; add new apps by registering one module here. */
export const PARSERS: readonly WorkoutParser[] = [hevyParser, gymworkParser];

export function getParser(source: ImportSource): WorkoutParser {
  return PARSERS.find((p) => p.source === source)!;
}

/** Auto-detect which app produced the pasted text, or null if unrecognized. */
export function detectSource(text: string): ImportSource | null {
  for (const parser of PARSERS) {
    if (parser.detect(text)) return parser.source;
  }
  return null;
}

/**
 * Parse workout share text using auto-detection or an explicit user-chosen source.
 * Returns null when source cannot be detected and no forcedSource was given.
 */
export function parseWorkoutText(text: string, forcedSource?: ImportSource): ParsedWorkout | null {
  const source = forcedSource ?? detectSource(text);
  if (!source) return null;
  return getParser(source).parse(text);
}
