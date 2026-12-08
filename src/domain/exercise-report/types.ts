// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { ImportSource } from '../schema/import-alias';

export type CustomExerciseOrigin = ImportSource | 'manual';

export type UnmatchedOutcome = 'custom' | 'skipped';

/** Device-local record of an external exercise name that was turned into a custom exercise or skipped. */
export interface UnmatchedImportRecord {
  source: ImportSource;
  name: string;
  outcome: UnmatchedOutcome;
  recordedAt: string;
}

export interface ExerciseReportAliasInput {
  source: ImportSource;
  externalName: string;
  /** Built-in exercise ID, or custom:<uuid> (never emitted in output). */
  exerciseId: string;
  /** Display name of the target exercise (built-in localized name or custom exercise name). */
  targetName: string;
}

export interface ExerciseReportCustomInput {
  name: string;
  /** Canonical equipment tokens (e.g. ['cable']) for machine-readable JSON. */
  equipment: readonly string[];
  /** Localized equipment label for Markdown table display. */
  equipmentLabel: string;
  /** Canonical primary muscle IDs (e.g. ['lats']) for machine-readable JSON. */
  muscles: readonly string[];
  /** Localized primary muscles label for Markdown table display. */
  musclesLabel: string;
  origin: CustomExerciseOrigin;
}

export interface ExerciseReportUnmatchedInput {
  source: ImportSource;
  name: string;
}

export interface ExerciseReportInput {
  aliases: readonly ExerciseReportAliasInput[];
  custom: readonly ExerciseReportCustomInput[];
  unmatched: readonly ExerciseReportUnmatchedInput[];
}

export interface ExerciseReportOptions {
  appVersion: string;
  appCommit: string;
  locale: 'zh-TW' | 'en';
}

export type ExerciseReportJsonAlias =
  | { source: ImportSource; name: string; exerciseId: string }
  | { source: ImportSource; name: string; customName: string };

export interface ExerciseReportJsonCustom {
  name: string;
  equipment: string;
  muscles: string[];
  origin: CustomExerciseOrigin;
}

export interface ExerciseReportJsonUnmatched {
  source: ImportSource;
  name: string;
}

export interface ExerciseReportJson {
  v: 1;
  app: string;
  aliases: ExerciseReportJsonAlias[];
  custom: ExerciseReportJsonCustom[];
  unmatched: ExerciseReportJsonUnmatched[];
}

export interface ExerciseReport {
  title: string;
  markdown: string;
  json: ExerciseReportJson;
}
