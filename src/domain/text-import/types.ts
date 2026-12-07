// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { ImportSource } from '../schema/import-alias';

export interface ParsedSet {
  weight: { value: number; unit: 'kg' | 'lb' };
  reps: number;
}

export interface ParsedExercise {
  externalName: string;
  equipmentHint?: string;
  sets: ParsedSet[];
}

export interface ParsedWorkout {
  source: ImportSource;
  title: string;
  date?: string;
  startTime?: string;
  durationMin?: number;
  exercises: ParsedExercise[];
  unparsedLines: string[];
}

export interface WorkoutParser {
  readonly source: ImportSource;
  detect: (text: string) => boolean;
  parse: (text: string) => ParsedWorkout;
}

export type MatchStatus = 'remembered' | 'matched' | 'guess' | 'new';

export interface MatchCandidate {
  exerciseId: string;
  score: number;
}

export interface ExerciseMatch {
  status: MatchStatus;
  exerciseId?: string;
  candidates: MatchCandidate[];
}

export type ImportMappingChoice =
  { kind: 'exercise'; exerciseId: string } | { kind: 'new' } | { kind: 'skip' };
