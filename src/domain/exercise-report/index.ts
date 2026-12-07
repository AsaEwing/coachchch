// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export {
  buildBlankIssueUrl,
  buildExerciseReport,
  buildIssueUrl,
  escapeMarkdownCell,
  getIssueUrlLength,
  GITHUB_REPORT_LABEL,
  GITHUB_URL_LIMIT,
} from './build-report';
export type {
  CustomExerciseOrigin,
  ExerciseReport,
  ExerciseReportAliasInput,
  ExerciseReportCustomInput,
  ExerciseReportInput,
  ExerciseReportJson,
  ExerciseReportJsonAlias,
  ExerciseReportJsonCustom,
  ExerciseReportJsonUnmatched,
  ExerciseReportOptions,
  ExerciseReportUnmatchedInput,
  UnmatchedImportRecord,
  UnmatchedOutcome,
} from './types';
export { MAX_UNMATCHED_NAMES, mergeUnmatchedRecords } from './unmatched';
