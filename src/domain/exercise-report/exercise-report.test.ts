// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  buildBlankIssueUrl,
  buildExerciseReport,
  buildIssueUrl,
  escapeMarkdownCell,
  getIssueUrlLength,
  GITHUB_REPORT_LABEL,
  GITHUB_URL_LIMIT,
  MAX_UNMATCHED_NAMES,
  mergeUnmatchedRecords,
  type ExerciseReportInput,
  type UnmatchedImportRecord,
} from './index';

const REPO_URL = 'https://github.com/AsaEwing/coachchch';

describe('escapeMarkdownCell', () => {
  it('escapes pipes and collapses newlines without corrupting table layout', () => {
    expect(escapeMarkdownCell('A | B\nC\r\nD')).toBe('A \\| B C D');
    expect(escapeMarkdownCell('  plain text  ')).toBe('plain text');
  });
});

describe('buildExerciseReport', () => {
  const fullInput: ExerciseReportInput = {
    aliases: [
      {
        source: 'hevy',
        externalName: '等側划船 （訓練機）',
        exerciseId: 'machine_iso_row',
        targetName: '單邊機械划船',
      },
      {
        source: 'gymwork',
        externalName: '單臂飛鳥 | 變體',
        exerciseId: 'custom:01900000-0000-7000-8000-000000000099',
        targetName: '單臂飛鳥\n變體',
      },
    ],
    custom: [
      {
        name: '坐姿斜下拉划船',
        equipment: ['cable'],
        equipmentLabel: '繩索',
        muscles: ['lats', 'middle back'],
        musclesLabel: '背闊肌、中背',
        origin: 'hevy',
      },
      {
        name: '自訂徒手動作',
        equipment: [],
        equipmentLabel: '',
        muscles: [],
        musclesLabel: '',
        origin: 'manual',
      },
    ],
    unmatched: [
      { source: 'hevy', name: '單臂飛鳥' },
      { source: 'gymwork', name: '史密斯機分腿蹲 | 測試' },
    ],
  };

  it('builds zh-TW report with all three sections, escaped table cells, JSON v1, and zero custom UUIDs', () => {
    const report = buildExerciseReport(fullInput, {
      appVersion: '0.1.0',
      appCommit: 'da024ae',
      locale: 'zh-TW',
    });

    expect(report.title).toBe('[動作回報] 2 個對應、2 個自訂動作、2 個未對應');
    expect(report.markdown.startsWith('<!-- coachchch exercise report v1 -->\n')).toBe(true);
    expect(report.markdown).toContain('App 版本：v0.1.0 (da024ae)');
    expect(report.markdown).toContain('## 動作對應');
    expect(report.markdown).toContain(
      '| Hevy | 等側划船 （訓練機） | 單邊機械划船 (`machine_iso_row`) |',
    );
    expect(report.markdown).toContain('| Gymwork | 單臂飛鳥 \\| 變體 | 單臂飛鳥 變體（自訂） |');
    expect(report.markdown).toContain('## 自訂動作');
    expect(report.markdown).toContain('| 名稱 | 器材 | 主要肌群 | 來源 |');
    expect(report.markdown).toContain('| 坐姿斜下拉划船 | 繩索 | 背闊肌、中背 | Hevy 匯入 |');
    expect(report.markdown).toContain('| 自訂徒手動作 | — | — | 手動新增 |');
    expect(report.markdown).toContain('## 比對不到的名稱');
    expect(report.markdown).toContain('| Gymwork | 史密斯機分腿蹲 \\| 測試 |');
    expect(report.markdown).toContain('<details><summary>機器可讀資料</summary>');

    // Custom UUID MUST NOT appear anywhere in markdown or JSON
    expect(report.markdown).not.toContain('01900000-0000-7000-8000-000000000099');
    expect(report.markdown).not.toContain('custom:');

    expect(report.json).toEqual({
      v: 1,
      app: 'da024ae',
      aliases: [
        { source: 'hevy', name: '等側划船 （訓練機）', exerciseId: 'machine_iso_row' },
        { source: 'gymwork', name: '單臂飛鳥 | 變體', customName: '單臂飛鳥\n變體' },
      ],
      custom: [
        {
          name: '坐姿斜下拉划船',
          equipment: 'cable',
          muscles: ['lats', 'middle back'],
          origin: 'hevy',
        },
        {
          name: '自訂徒手動作',
          equipment: '',
          muscles: [],
          origin: 'manual',
        },
      ],
      unmatched: [
        { source: 'hevy', name: '單臂飛鳥' },
        { source: 'gymwork', name: '史密斯機分腿蹲 | 測試' },
      ],
    });
  });

  it('supports English locale and omits commit parens when appCommit is empty', () => {
    const report = buildExerciseReport(
      {
        aliases: [
          {
            source: 'hevy',
            externalName: 'Single Arm Fly',
            exerciseId: 'custom:01900000-0000-7000-8000-000000000001',
            targetName: 'Single Arm Fly',
          },
        ],
        custom: [
          {
            name: 'Single Arm Fly',
            equipment: ['cable'],
            equipmentLabel: 'Cable',
            muscles: ['shoulders'],
            musclesLabel: 'Shoulders',
            origin: 'gymwork',
          },
        ],
        unmatched: [],
      },
      { appVersion: '0.2.0', appCommit: '', locale: 'en' },
    );

    expect(report.title).toBe('[Exercise Report] 1 aliases, 1 custom exercises, 0 unmatched');
    expect(report.markdown).toContain('App version: v0.2.0\n');
    expect(report.markdown).toContain('## Exercise Mappings');
    expect(report.markdown).toContain('| Hevy | Single Arm Fly | Single Arm Fly (custom) |');
    expect(report.markdown).toContain('## Custom Exercises');
    expect(report.markdown).toContain('| Single Arm Fly | Cable | Shoulders | Gymwork import |');
    expect(report.markdown).not.toContain('## Unmatched Names');
    expect(report.markdown).toContain('<details><summary>Machine-readable data</summary>');
    expect(report.json.app).toBe('0.2.0');

    const zhNoCommit = buildExerciseReport(
      { aliases: [], custom: [], unmatched: [] },
      { appVersion: '0.2.0', appCommit: '', locale: 'zh-TW' },
    );
    expect(zhNoCommit.markdown).toContain('App 版本：v0.2.0\n');

    const enWithCommit = buildExerciseReport(
      { aliases: [], custom: [], unmatched: [] },
      { appVersion: '0.2.0', appCommit: 'da024ae', locale: 'en' },
    );
    expect(enWithCommit.markdown).toContain('App version: v0.2.0 (da024ae)\n');
  });

  it('omits empty sections in all combinations', () => {
    const onlyUnmatched = buildExerciseReport(
      { aliases: [], custom: [], unmatched: [{ source: 'hevy', name: 'Mystic Row' }] },
      { appVersion: '0.1.0', appCommit: 'abc1234', locale: 'zh-TW' },
    );
    expect(onlyUnmatched.markdown).not.toContain('## 動作對應');
    expect(onlyUnmatched.markdown).not.toContain('## 自訂動作');
    expect(onlyUnmatched.markdown).toContain('## 比對不到的名稱');

    const onlyAliases = buildExerciseReport(
      {
        aliases: [
          {
            source: 'gymwork',
            externalName: '高位划船機',
            exerciseId: 'machine_high_row',
            targetName: '機械高位划船',
          },
        ],
        custom: [],
        unmatched: [],
      },
      { appVersion: '0.1.0', appCommit: 'abc1234', locale: 'zh-TW' },
    );
    expect(onlyAliases.markdown).toContain('## 動作對應');
    expect(onlyAliases.markdown).not.toContain('## 自訂動作');
    expect(onlyAliases.markdown).not.toContain('## 比對不到的名稱');

    const allEmpty = buildExerciseReport(
      { aliases: [], custom: [], unmatched: [] },
      { appVersion: '0.1.0', appCommit: 'abc1234', locale: 'zh-TW' },
    );
    expect(allEmpty.markdown).not.toContain('## 動作對應');
    expect(allEmpty.markdown).not.toContain('## 自訂動作');
    expect(allEmpty.markdown).not.toContain('## 比對不到的名稱');
    expect(allEmpty.json.aliases).toEqual([]);
  });

  it('never leaks fictional trainee name, coach name, weights, reps, dates, or session/custom UUIDs', () => {
    // Construct surrounding sensitive domain objects to verify report output contains none of them
    const sensitive = {
      traineeName: '虛構學員王大明',
      coachName: '虛構教練李小華',
      weight: '142.5 kg',
      reps: '12 reps',
      date: '2026-08-13',
      sessionId: '01900000-0000-7000-8000-aaaaaaaaaaaa',
      customUuid: '01900000-0000-7000-8000-bbbbbbbbbbbb',
    };

    const report = buildExerciseReport(
      {
        aliases: [
          {
            source: 'hevy',
            externalName: '斜板推舉',
            exerciseId: `custom:${sensitive.customUuid}`,
            targetName: '斜板推舉',
          },
        ],
        custom: [
          {
            name: '斜板推舉',
            equipment: ['dumbbell'],
            equipmentLabel: '啞鈴',
            muscles: ['chest'],
            musclesLabel: '胸',
            origin: 'hevy',
          },
        ],
        unmatched: [{ source: 'hevy', name: '斜板推舉' }],
      },
      { appVersion: '0.1.0', appCommit: 'da024ae', locale: 'zh-TW' },
    );

    const serialized = `${report.title}\n${report.markdown}\n${JSON.stringify(report.json)}`;
    for (const secret of Object.values(sensitive)) {
      expect(serialized).not.toContain(secret);
    }
  });
});

describe('buildIssueUrl & buildBlankIssueUrl', () => {
  it('builds a valid prefilled GitHub Issue URL with labels=exercise-report', () => {
    const report = buildExerciseReport(
      {
        aliases: [],
        custom: [],
        unmatched: [{ source: 'hevy', name: 'Cable Fly' }],
      },
      { appVersion: '0.1.0', appCommit: 'da024ae', locale: 'en' },
    );
    const url = buildIssueUrl(report, `${REPO_URL}/`);
    expect(url).not.toBeNull();
    const parsed = new URL(url!);
    expect(parsed.origin + parsed.pathname).toBe(`${REPO_URL}/issues/new`);
    expect(parsed.searchParams.get('title')).toBe(report.title);
    expect(parsed.searchParams.get('body')).toBe(report.markdown);
    expect(parsed.searchParams.get('labels')).toBe(GITHUB_REPORT_LABEL);
    expect(getIssueUrlLength(report, REPO_URL)).toBe(url!.length);
  });

  it('allows URLs exactly at GITHUB_URL_LIMIT (8000) and returns null at 8001', () => {
    const title = 'T';
    const baseLen = getIssueUrlLength({ title, markdown: '' }, REPO_URL);
    const exactMarkdown = 'a'.repeat(GITHUB_URL_LIMIT - baseLen);
    expect(getIssueUrlLength({ title, markdown: exactMarkdown }, REPO_URL)).toBe(GITHUB_URL_LIMIT);
    expect(buildIssueUrl({ title, markdown: exactMarkdown }, REPO_URL)).not.toBeNull();

    const overMarkdown = 'a'.repeat(GITHUB_URL_LIMIT - baseLen + 1);
    expect(getIssueUrlLength({ title, markdown: overMarkdown }, REPO_URL)).toBe(
      GITHUB_URL_LIMIT + 1,
    );
    expect(buildIssueUrl({ title, markdown: overMarkdown }, REPO_URL)).toBeNull();
  });

  it('builds a blank issue URL containing only title and labels', () => {
    const url = buildBlankIssueUrl('[動作回報] 1 個對應、0 個自訂動作、0 個未對應', REPO_URL);
    const parsed = new URL(url);
    expect(parsed.origin + parsed.pathname).toBe(`${REPO_URL}/issues/new`);
    expect(parsed.searchParams.get('title')).toBe('[動作回報] 1 個對應、0 個自訂動作、0 個未對應');
    expect(parsed.searchParams.get('labels')).toBe(GITHUB_REPORT_LABEL);
    expect(parsed.searchParams.get('body')).toBeNull();
  });
});

describe('mergeUnmatchedRecords', () => {
  it('deduplicates by (source, normalized name), keeps latest outcome, ignores blank names, and caps at 200', () => {
    const existing: UnmatchedImportRecord[] = [
      { source: 'hevy', name: '  ', outcome: 'skipped', recordedAt: '2026-08-01T00:00:00Z' },
      {
        source: 'hevy',
        name: 'Single Arm Fly',
        outcome: 'skipped',
        recordedAt: '2026-08-01T00:00:00Z',
      },
      {
        source: 'gymwork',
        name: 'Single Arm Fly',
        outcome: 'skipped',
        recordedAt: '2026-08-02T00:00:00Z',
      },
    ];
    const incoming: UnmatchedImportRecord[] = [
      { source: 'hevy', name: '   ', outcome: 'custom', recordedAt: '2026-08-03T00:00:00Z' },
      {
        source: 'hevy',
        name: '  single   arm fly ',
        outcome: 'custom',
        recordedAt: '2026-08-03T00:00:00Z',
      },
    ];

    const merged = mergeUnmatchedRecords(existing, incoming);
    expect(merged).toHaveLength(2);
    expect(merged[0]).toEqual({
      source: 'gymwork',
      name: 'Single Arm Fly',
      outcome: 'skipped',
      recordedAt: '2026-08-02T00:00:00Z',
    });
    expect(merged[1]).toEqual({
      source: 'hevy',
      name: 'single   arm fly',
      outcome: 'custom',
      recordedAt: '2026-08-03T00:00:00Z',
    });

    // Test FIFO cap at MAX_UNMATCHED_NAMES (200)
    const many: UnmatchedImportRecord[] = Array.from(
      { length: MAX_UNMATCHED_NAMES + 15 },
      (_, i) => ({
        source: 'hevy',
        name: `Exercise ${i}`,
        outcome: i % 2 === 0 ? 'custom' : 'skipped',
        recordedAt: `2026-08-01T00:00:${String(i % 60).padStart(2, '0')}Z`,
      }),
    );
    const capped = mergeUnmatchedRecords([], many);
    expect(capped).toHaveLength(MAX_UNMATCHED_NAMES);
    expect(capped[0]!.name).toBe('Exercise 15');
    expect(capped[capped.length - 1]!.name).toBe(`Exercise ${MAX_UNMATCHED_NAMES + 14}`);
  });
});
