// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { CUSTOM_PREFIX } from '../schema/common';
import type { ImportSource } from '../schema/import-alias';
import type {
  CustomExerciseOrigin,
  ExerciseReport,
  ExerciseReportInput,
  ExerciseReportJson,
  ExerciseReportJsonAlias,
  ExerciseReportOptions,
} from './types';

export const GITHUB_URL_LIMIT = 8000;
export const GITHUB_REPORT_LABEL = 'exercise-report';

const REPORT_HEADER_COMMENT = '<!-- coachchch exercise report v1 -->';

interface LocaleCopy {
  title: (a: number, c: number, u: number) => string;
  appVersion: (v: string, commit: string) => string;
  aliasesHeading: string;
  aliasesHeader: string;
  customHeading: string;
  customHeader: string;
  unmatchedHeading: string;
  unmatchedHeader: string;
  customTarget: (name: string) => string;
  origin: Record<CustomExerciseOrigin, string>;
  machineSummary: string;
}

const COPY: Record<'zh-TW' | 'en', LocaleCopy> = {
  'zh-TW': {
    title: (a, c, u) => `[動作回報] ${a} 個對應、${c} 個自訂動作、${u} 個未對應`,
    appVersion: (v, commit) => (commit ? `App 版本：v${v} (${commit})` : `App 版本：v${v}`),
    aliasesHeading: '## 動作對應',
    aliasesHeader: '| 來源 | 外部名稱 | 對應動作 |',
    customHeading: '## 自訂動作',
    customHeader: '| 名稱 | 器材 | 主要肌群 | 來源 |',
    unmatchedHeading: '## 比對不到的名稱',
    unmatchedHeader: '| 來源 | 外部名稱 |',
    customTarget: (name) => `${name}（自訂）`,
    origin: { hevy: 'Hevy 匯入', gymwork: 'Gymwork 匯入', manual: '手動新增' },
    machineSummary: '機器可讀資料',
  },
  en: {
    title: (a, c, u) => `[Exercise Report] ${a} aliases, ${c} custom exercises, ${u} unmatched`,
    appVersion: (v, commit) => (commit ? `App version: v${v} (${commit})` : `App version: v${v}`),
    aliasesHeading: '## Exercise Mappings',
    aliasesHeader: '| Source | External Name | Mapped Exercise |',
    customHeading: '## Custom Exercises',
    customHeader: '| Name | Equipment | Primary Muscles | Source |',
    unmatchedHeading: '## Unmatched Names',
    unmatchedHeader: '| Source | External Name |',
    customTarget: (name) => `${name} (custom)`,
    origin: { hevy: 'Hevy import', gymwork: 'Gymwork import', manual: 'Manual' },
    machineSummary: 'Machine-readable data',
  },
};

function sourceLabel(source: ImportSource): string {
  return source === 'hevy' ? 'Hevy' : 'Gymwork';
}

/** Escapes Markdown table cell delimiters (`|`) and collapses line breaks into single spaces. */
export function escapeMarkdownCell(value: string): string {
  return value
    .replace(/\r?\n+/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

function isCustomExerciseId(exerciseId: string): boolean {
  return exerciseId.startsWith(CUSTOM_PREFIX);
}

/**
 * Builds the privacy-safe Exercise Report title, Markdown body, and machine-readable JSON v1 payload.
 * Never includes trainee names, coach names, weights, reps, dates, session IDs, or custom exercise UUIDs.
 */
export function buildExerciseReport(
  input: ExerciseReportInput,
  options: ExerciseReportOptions,
): ExerciseReport {
  const copy = COPY[options.locale];
  const aCount = input.aliases.length;
  const cCount = input.custom.length;
  const uCount = input.unmatched.length;

  const title = copy.title(aCount, cCount, uCount);
  const commit = options.appCommit.trim();
  const lines: string[] = [REPORT_HEADER_COMMENT, copy.appVersion(options.appVersion, commit), ''];

  const jsonAliases: ExerciseReportJsonAlias[] = [];
  if (aCount > 0) {
    lines.push(copy.aliasesHeading, copy.aliasesHeader, '|---|---|---|');
    for (const item of input.aliases) {
      const extCell = escapeMarkdownCell(item.externalName);
      const targetCell = escapeMarkdownCell(item.targetName);
      if (isCustomExerciseId(item.exerciseId)) {
        lines.push(
          `| ${sourceLabel(item.source)} | ${extCell} | ${copy.customTarget(targetCell)} |`,
        );
        jsonAliases.push({
          source: item.source,
          name: item.externalName,
          customName: item.targetName,
        });
      } else {
        const safeId = escapeMarkdownCell(item.exerciseId).replace(/`/g, '');
        lines.push(`| ${sourceLabel(item.source)} | ${extCell} | ${targetCell} (\`${safeId}\`) |`);
        jsonAliases.push({
          source: item.source,
          name: item.externalName,
          exerciseId: item.exerciseId,
        });
      }
    }
    lines.push('');
  }

  const jsonCustom: ExerciseReportJson['custom'] = [];
  if (cCount > 0) {
    lines.push(copy.customHeading, copy.customHeader, '|---|---|---|---|');
    for (const item of input.custom) {
      const nameCell = escapeMarkdownCell(item.name);
      const eqCell = escapeMarkdownCell(item.equipmentLabel) || '—';
      const musCell = escapeMarkdownCell(item.musclesLabel) || '—';
      const originCell = copy.origin[item.origin];
      lines.push(`| ${nameCell} | ${eqCell} | ${musCell} | ${originCell} |`);
      jsonCustom.push({
        name: item.name,
        equipment: item.equipment.join(', '),
        muscles: [...item.muscles],
        origin: item.origin,
      });
    }
    lines.push('');
  }

  const jsonUnmatched: ExerciseReportJson['unmatched'] = [];
  if (uCount > 0) {
    lines.push(copy.unmatchedHeading, copy.unmatchedHeader, '|---|---|');
    for (const item of input.unmatched) {
      lines.push(`| ${sourceLabel(item.source)} | ${escapeMarkdownCell(item.name)} |`);
      jsonUnmatched.push({ source: item.source, name: item.name });
    }
    lines.push('');
  }

  const json: ExerciseReportJson = {
    v: 1,
    app: commit || options.appVersion,
    aliases: jsonAliases,
    custom: jsonCustom,
    unmatched: jsonUnmatched,
  };

  lines.push(
    `<details><summary>${copy.machineSummary}</summary>`,
    '',
    '```json',
    JSON.stringify(json),
    '```',
    '</details>',
  );

  return {
    title,
    markdown: lines.join('\n'),
    json,
  };
}

function normalizeRepoUrl(repoUrl: string): string {
  return repoUrl.replace(/\/+$/, '');
}

function buildRawIssueUrl(
  report: Pick<ExerciseReport, 'title' | 'markdown'>,
  repoUrl: string,
): string {
  const base = normalizeRepoUrl(repoUrl);
  return `${base}/issues/new?title=${encodeURIComponent(report.title)}&body=${encodeURIComponent(report.markdown)}&labels=${GITHUB_REPORT_LABEL}`;
}

/** Returns the exact encoded length of the prefilled GitHub Issue URL. */
export function getIssueUrlLength(
  report: Pick<ExerciseReport, 'title' | 'markdown'>,
  repoUrl: string,
): number {
  return buildRawIssueUrl(report, repoUrl).length;
}

/**
 * Builds a prefilled GitHub Issue URL with `labels=exercise-report`.
 * Returns `null` when the full encoded URL exceeds `GITHUB_URL_LIMIT` (8000 characters).
 */
export function buildIssueUrl(
  report: Pick<ExerciseReport, 'title' | 'markdown'>,
  repoUrl: string,
): string | null {
  const url = buildRawIssueUrl(report, repoUrl);
  if (url.length > GITHUB_URL_LIMIT) return null;
  return url;
}

/** Builds a GitHub Issue URL carrying only the title and `exercise-report` label (used when body exceeds limit). */
export function buildBlankIssueUrl(title: string, repoUrl: string): string {
  const base = normalizeRepoUrl(repoUrl);
  return `${base}/issues/new?title=${encodeURIComponent(title)}&labels=${GITHUB_REPORT_LABEL}`;
}
