// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '../domain/ids';
import { createProgram, linkWithNext, newSet, newSlot, updateDay } from '../domain/program-ops';
import type { PlannedSet, Program } from '../domain/schema/program';
import { makeSession, makeSet, makeTrainee } from '../domain/test-fixtures';
import { translate, type MessageKey, type Params } from '../i18n';
import { IMAGE_WIDTH, renderSchedule, wrapText, type DrawContext } from './canvas-schedule';
import { BOM, CSV_COLUMNS, csvCell, sessionsToCsv, type ExerciseLabels } from './csv';
import { exportFileName } from './filename';
import { AI_FORMAT, toAiMarkdown } from './markdown-ai';
import { aiPrompt } from './prompt';
import { buildSchedule, type ScheduleContext } from './schedule';

const t = (key: MessageKey, params?: Params) => translate('zh-TW', key, params);
const kg = (value: number) => ({ value, unit: 'kg' as const });
const lb = (value: number) => ({ value, unit: 'lb' as const });
const EXERCISES: Record<string, ExerciseLabels> = {
  bb_back_squat: { zh: '槓鈴背蹲舉', en: 'Barbell Squat', loadType: 'load' },
  bb_bench_press: { zh: '槓鈴臥推', en: 'Bench Press', loadType: 'load' },
  plank: { zh: null, en: 'Plank', loadType: 'time' },
};
const exercise = (id: string) => EXERCISES[id];
const OPTIONS = { formula: 'epley' as const, useRpe: true };

function planned(over: Partial<PlannedSet['target']>, type: PlannedSet['type'] = 'working') {
  const s = newSet(1, type);
  return { ...s, target: { ...s.target, ...over } };
}

/** 1 week × 2 days: day 1 = A squat (2 warm-ups, 3×5 @ 75 %, 1×3), B1/B2 superset. */
function sampleProgram(): Program {
  const base = createProgram({ name: '八週增肌', weeks: 1, daysPerWeek: 2, traineeId: 'x' });
  const day = base.weeks[0]!.days[0]!;
  const squat = {
    ...newSlot(1, 'bb_back_squat'),
    note: '注意膝蓋',
    sets: [
      planned({ reps: { min: 5, max: 5 }, load: kg(40) }, 'warmup'),
      planned({ reps: { min: 5, max: 5 }, load: kg(40) }, 'warmup'),
      planned({ reps: { min: 5, max: 5 }, pct1RM: 75, rpe: 8, restSec: 180 }),
      planned({
        reps: { min: 5, max: 5 },
        pct1RM: 75,
        rpe: 8,
        restSec: 180,
        note: '最後一組可力竭',
      }),
      planned({ reps: { min: 5, max: 5 }, pct1RM: 75, rpe: 8, restSec: 180 }),
      planned({ reps: { min: 3, max: 3 }, load: lb(225), rir: 1 }),
    ],
  };
  const bench = { ...newSlot(2, 'bb_bench_press'), sets: [planned({ reps: { min: 8, max: 10 } })] };
  const plank = {
    ...newSlot(3, 'plank'),
    sets: [
      planned({ durationSec: 45 }),
      planned({ distance: { value: 1, unit: 'km' } }),
      planned({}),
    ],
  };
  const withSlots = updateDay(base, day.id, (d) => ({
    ...d,
    name: '下肢',
    slots: linkWithNext([squat, bench, plank], bench.id),
  }));
  return {
    ...withSlots,
    weeks: [{ ...withSlots.weeks[0]!, note: '減量週' }],
    createdAt: '',
    updatedAt: '',
  } as Program;
}

function scheduleCtx(over: Partial<ScheduleContext> = {}): ScheduleContext {
  return {
    t,
    traineeName: '小明',
    coachName: '測試教練',
    date: '2026-12-04',
    names: (id) => ({ name: EXERCISES[id]?.zh ?? id, altName: EXERCISES[id]?.en ?? null }),
    pctLoad: () => kg(75),
    ...over,
  };
}

describe('buildSchedule', () => {
  it('lays out a day with labels, grouped sets, %1RM loads and notes', () => {
    const program = sampleProgram();
    const s = buildSchedule(program, { kind: 'program' }, scheduleCtx());
    expect(s.title).toBe('八週增肌');
    expect(s.meta).toEqual(['學生：小明', '教練：測試教練', '日期：2026-12-04']);
    expect(s.days.map((d) => d.title)).toEqual(['W1D1 下肢', 'W1D2']);
    expect(s.days[0]!.note).toBe('減量週');
    expect(s.days[1]!.note).toBe('');
    const [squat, bench, plank] = s.days[0]!.rows;
    expect(squat).toMatchObject({
      label: 'A',
      name: '槓鈴背蹲舉',
      altName: 'Barbell Squat',
      superset: false,
    });
    expect(squat!.note).toBe('注意膝蓋；最後一組可力竭');
    expect(squat!.groups).toEqual([
      { sets: '熱身 2 × 5', load: '40 kg', effort: '', rest: '' },
      { sets: '3 × 5', load: '75%（≈ 75 kg）', effort: 'RPE 8', rest: '180 秒' },
      { sets: '1 × 3', load: '225 lb', effort: 'RIR 1', rest: '' },
    ]);
    expect(bench).toMatchObject({ label: 'B1', superset: true, groups: [{ sets: '1 × 8-10' }] });
    expect(plank!.label).toBe('B2');
    expect(plank!.groups.map((g) => g.sets)).toEqual(['1 × 45 秒', '1 × 1 km', '1 × —']);
  });

  it('shows the percentage alone without a 1RM, and filters by week or day', () => {
    const program = sampleProgram();
    const ctx = scheduleCtx({ pctLoad: () => null, traineeName: null, coachName: null });
    const week = buildSchedule(program, { kind: 'week', weekId: program.weeks[0]!.id }, ctx);
    expect(week.meta).toEqual(['日期：2026-12-04']);
    expect(week.days[0]!.rows[0]!.groups[1]!.load).toBe('75%');
    const day2 = program.weeks[0]!.days[1]!;
    const day = buildSchedule(program, { kind: 'day', dayId: day2.id }, ctx);
    expect(day.days).toHaveLength(1);
    expect(day.days[0]!.note).toBe('減量週');
    expect(buildSchedule(program, { kind: 'week', weekId: 'none' }, ctx).days).toEqual([]);
  });
});

describe('canvas schedule', () => {
  /** Fake 2D context: every character is half the font size wide. */
  function fakeContext() {
    const calls: { text: string; x: number; y: number }[] = [];
    const rects: number[][] = [];
    const ctx = {
      font: '',
      fillStyle: '',
      textBaseline: 'alphabetic',
      measureText(text: string) {
        const size = Number(/(\d+)px/.exec(this.font)?.[1] ?? 10);
        return { width: [...text].length * size * 0.5 } as TextMetrics;
      },
      fillText(text: string, x: number, y: number) {
        calls.push({ text, x, y });
      },
      fillRect(...args: number[]) {
        rects.push(args);
      },
    };
    return { ctx: ctx as unknown as DrawContext, calls, rects };
  }

  it('wraps CJK anywhere and Latin at spaces', () => {
    const { ctx } = fakeContext();
    ctx.font = '400 10px x';
    expect(wrapText(ctx, '一二三四五六', 20)).toEqual(['一二三四', '五六']);
    expect(wrapText(ctx, 'ab cd ef', 25)).toEqual(['ab cd', 'ef']);
    expect(wrapText(ctx, 'abcdefgh', 20)).toEqual(['abcd', 'efgh']);
    expect(wrapText(ctx, 'ab cdef', 25)).toEqual(['ab', 'cdef']);
    expect(wrapText(ctx, 'ab  cd', 10)).toEqual(['ab', 'cd']);
    expect(wrapText(ctx, 'a\nb', 100)).toEqual(['a', 'b']);
  });

  it('measures and draws the same height, with superset bars', () => {
    const program = sampleProgram();
    const schedule = buildSchedule(program, { kind: 'program' }, scheduleCtx());
    const measure = fakeContext();
    const height = renderSchedule(measure.ctx, schedule, false);
    expect(measure.calls).toEqual([]);
    const draw = fakeContext();
    expect(renderSchedule(draw.ctx, schedule, true)).toBe(height);
    const texts = draw.calls.map((c) => c.text);
    expect(texts).toContain('八週增肌');
    expect(texts).toContain('W1D2');
    expect(texts).toContain('—');
    expect(texts.some((x) => x.startsWith('3 × 5  ·  75%'))).toBe(true);
    // Background, one band per day, superset bars and rules.
    expect(draw.rects[0]).toEqual([0, 0, IMAGE_WIDTH, 100_000]);
    expect(draw.rects.filter((r) => r[2] === 6)).toHaveLength(2);
    expect(draw.calls.every((c) => c.x + 0 <= IMAGE_WIDTH)).toBe(true);
  });

  it('sizes the day title band from wrapped lines, ends superset bars at text bottom, and clears 3-char labels', () => {
    // Long day title wraps to 2 lines: "W1D1" + 48 CJK chars (inner = 968px, 20px/char in fakeContext).
    const longTitle = 'W1D1 ' + '下肢肌力與爆發力訓練課表'.repeat(4);
    const schedule = {
      title: '測試課表',
      meta: ['日期：2026-12-04'],
      days: [
        {
          id: 'd1',
          title: longTitle,
          note: '',
          rows: [
            {
              label: 'A10',
              name: '槓鈴臥推',
              altName: 'Bench Press',
              superset: true,
              groups: [{ sets: '3 × 8', load: '60 kg', effort: 'RPE 8', rest: '90 秒' }],
              note: '',
            },
            {
              label: 'A11',
              name: '槓鈴划船',
              altName: null,
              superset: true,
              groups: [{ sets: '3 × 10', load: '50 kg', effort: '', rest: '60 秒' }],
              note: '背部夾緊',
            },
          ],
        },
      ],
    };

    const measure = fakeContext();
    const height = renderSchedule(measure.ctx, schedule, false);
    const draw = fakeContext();
    expect(renderSchedule(draw.ctx, schedule, true)).toBe(height);

    // Day title wraps to 2 lines -> band height = 18*2 + 54 + 40 = 130 (not fixed 76).
    const bandRect = draw.rects.find((r) => r[2] === IMAGE_WIDTH - 56 * 2 + 32)!;
    expect(bandRect[3]).toBe(130);
    const titleCalls = draw.calls.filter(
      (c) => c.y >= bandRect[1]! && c.y < bandRect[1]! + bandRect[3]!,
    );
    expect(titleCalls).toHaveLength(2);
    expect(titleCalls[1]!.y + 40).toBeLessThanOrEqual(bandRect[1]! + bandRect[3]!);

    // Label column clears 3-char labels like A10 before the exercise name.
    const a10 = draw.calls.find((c) => c.text === 'A10')!;
    const bench = draw.calls.find((c) => c.text === '槓鈴臥推')!;
    expect(bench.x - a10.x).toBeGreaterThanOrEqual(92);

    // Superset bars end at the bottom of the last text line (no trailing line gap).
    const bars = draw.rects.filter((r) => r[2] === 6);
    expect(bars).toHaveLength(2);
    const firstGroup = draw.calls.find((c) => c.text.startsWith('3 × 8'))!;
    expect(bars[0]![1]! + bars[0]![3]!).toBe(firstGroup.y + 32);
    const secondNote = draw.calls.find((c) => c.text === '背部夾緊')!;
    expect(bars[1]![1]! + bars[1]![3]!).toBe(secondNote.y + 28);
  });
});

describe('csv', () => {
  it('quotes, escapes and guards against formulas', () => {
    expect(csvCell(null)).toBe('');
    expect(csvCell(undefined)).toBe('');
    expect(csvCell(true)).toBe('true');
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line\nbreak')).toBe('"line\nbreak"');
    expect(csvCell('=SUM(A1)')).toBe("'=SUM(A1)");
    expect(csvCell('@cmd,x')).toBe('"\'@cmd,x"');
  });

  it('writes one row per set with original and converted loads', () => {
    const trainee = makeTrainee({ nickname: '小明' });
    const program = sampleProgram();
    const day = program.weeks[0]!.days[0]!;
    const pctSet = day.slots[0]!.sets[2]!;
    const session = makeSession(
      trainee.id,
      '2026-11-02',
      [
        makeSet({
          plannedSetId: pctSet.id,
          target: { reps: 5, load: kg(75), rpe: 8 },
          actual: { reps: 5, load: kg(80), rpe: 8 },
        }),
        makeSet({ actual: { reps: 3, load: lb(225), rpe: null }, completed: false, note: '=1+1' }),
      ],
      { programId: program.id, dayId: day.id, weekId: program.weeks[0]!.id },
    );
    session.entries[0]!.supersetGroup = 'A';
    const free = makeSession(
      trainee.id,
      '2026-11-01',
      [makeSet({ actual: { reps: null, load: null, rpe: null } })],
      {},
      'mystery',
    );
    const other = makeSession('someone', '2026-11-01', [makeSet()]);
    const deleted = makeSession(trainee.id, '2026-11-01', [makeSet()], {
      deletedAt: '2026-11-03T00:00:00Z',
    });
    const planned = makeSession(trainee.id, '2026-12-24', [makeSet()], { status: 'planned' });
    const csv = sessionsToCsv({
      trainee,
      sessions: [session, free, other, deleted, planned],
      programs: [program],
      exercise,
      options: OPTIONS,
    });
    expect(csv.startsWith(BOM)).toBe(true);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    const lines = csv.slice(1).trimEnd().split('\r\n');
    expect(lines[0]).toBe(CSV_COLUMNS.join(','));
    expect(lines).toHaveLength(4);
    expect(lines[1]).toBe('2026-11-01,小明,,,,mystery,,,1,working,,,,,,,,,,,,,true,');
    expect(lines[2]).toBe(
      '2026-11-02,小明,八週增肌,1,1,bb_back_squat,槓鈴背蹲舉,Barbell Squat,1,working,A,5,75,kg,75,8,5,80,kg,80,8,98.67,true,',
    );
    expect(lines[3]).toBe(
      "2026-11-02,小明,八週增肌,1,1,bb_back_squat,槓鈴背蹲舉,Barbell Squat,2,working,A,,,,,,3,225,lb,102.06,,,false,'=1+1",
    );
  });
});

describe('ai markdown', () => {
  it('writes front matter, program progress, session tables and the e1RM trend', () => {
    const trainee = makeTrainee({
      nickname: '小明 "Ming"',
      sex: 'M',
      birthYear: 1998,
      heightCm: 175,
      bodyMetrics: [{ date: '2026-10-01', bodyweight: lb(160) }],
    });
    const program = { ...sampleProgram(), traineeId: trainee.id };
    const day = program.weeks[0]!.days[0]!;
    const s1 = makeSession(
      trainee.id,
      '2026-11-02',
      [
        makeSet({
          target: { reps: 5, load: kg(100), rpe: 8 },
          actual: { reps: 5, load: kg(100), rpe: 8 },
        }),
        makeSet({
          type: 'warmup',
          target: { reps: 5, load: null, rpe: null },
          actual: { reps: 5, load: null, rpe: null },
        }),
        makeSet({ completed: false }),
        makeSet({ actual: { reps: 20, load: kg(50), rpe: null } }),
      ],
      {
        programId: program.id,
        dayId: day.id,
        status: 'completed',
        note: '狀況好 | 睡得多',
        bodyweight: kg(72),
      },
    );
    const s2 = makeSession(
      trainee.id,
      '2026-11-09',
      [makeSet({ actual: { reps: 5, load: lb(250), rpe: null } })],
      {
        status: 'in_progress',
      },
    );
    const plank = makeSession(
      trainee.id,
      '2026-11-10',
      [
        makeSet({ actual: { reps: null, load: null, rpe: null, durationSec: 60 } }),
        makeSet({
          actual: { reps: null, load: kg(10), rpe: null, distance: { value: 2, unit: 'km' } },
        }),
        makeSet({ target: null, actual: { reps: null, load: null, rpe: null } }),
      ],
      {},
      'plank',
    );
    const planned = makeSession(trainee.id, '2026-11-20', [makeSet()], { status: 'planned' });
    const md = toAiMarkdown({
      t,
      trainee,
      sessions: [plank, s2, s1, planned],
      programs: [program, { ...program, id: uuidv7(), traineeId: 'someone' }],
      exercise,
      options: OPTIONS,
      displayUnit: 'kg',
      exportedAt: '2026-12-04T21:30:00+08:00',
    });
    expect(md).toContain(`format: ${AI_FORMAT}`);
    expect(md).toContain('e1rm_formula: epley_rpe_adjusted');
    expect(md).toContain(
      'trainee: { nickname: "小明 \\"Ming\\"", sex: "M", birth_year: 1998, height_cm: 175, bodyweight_kg: 72.6 }',
    );
    expect(md).toContain('# 訓練紀錄：小明 "Ming"（2026-11-02 ~ 2026-11-10）');
    expect(md).toContain('## 目前課程計畫：八週增肌（進度 W1D2 / W1D2）');
    expect(md).toContain('## 2026-11-02（W1D1 下肢）');
    expect(md).toContain('身體重量: 72 kg'.replace('身體重量', t('trainee.bodyweight')));
    expect(md).toContain(
      '| 槓鈴背蹲舉 Barbell Squat | 1 | 5 × 100 kg @8 | 5 × 100 kg | 8 | 123.3 |',
    );
    expect(md).toContain('| 槓鈴背蹲舉 Barbell Squat | 2 (warmup) | 5 | 5 |  |  |');
    expect(md).toContain('| 3 | — | 未完成 |  |  |');
    expect(md).toContain('| 4 | — | 20 × 50 kg |  | ≈83.3 |');
    expect(md).toContain('訓練備註: 狀況好 | 睡得多');
    expect(md).toContain('## 2026-11-09（自由訓練，進行中）');
    expect(md).toContain('| Plank | 1 | — | 60 s |');
    expect(md).toContain('| Plank | 2 | — | 10 kg, 2 km |');
    expect(md).toContain('| Plank | 3 | — | — |');
    expect(md).not.toContain('2026-11-20');
    expect(md).toContain('## 各動作 e1RM 趨勢（kg）');
    expect(md).toContain('| 動作 | 11/02 | 11/09 |');
    expect(md).toContain('| 槓鈴背蹲舉 Barbell Squat | 123.3 | 132.3 |');
  });

  it('leaves out trend rows for exercises not trained in the shown dates', () => {
    const trainee = makeTrainee({ nickname: '阿華' });
    const squat = makeSession(trainee.id, '2026-10-01', [makeSet()]);
    const benches = Array.from({ length: 9 }, (_, i) =>
      makeSession(
        trainee.id,
        `2026-11-${String(i + 10).padStart(2, '0')}`,
        [makeSet()],
        {},
        'bb_bench_press',
      ),
    );
    const md = toAiMarkdown({
      t,
      trainee,
      sessions: [squat, ...benches],
      programs: [],
      exercise,
      options: OPTIONS,
      displayUnit: 'kg',
      exportedAt: 'now',
    });
    const trend = md.slice(md.indexOf('## 各動作 e1RM 趨勢'));
    expect(trend).toContain('| 動作 | 11/11 |');
    expect(trend).not.toContain('11/10');
    expect(trend).toContain('| 槓鈴臥推 Bench Press |');
    expect(trend).not.toContain('槓鈴背蹲舉');
  });

  it('filters by date range and handles no sessions or finished programs', () => {
    const trainee = makeTrainee({ nickname: '阿華' });
    const program = {
      ...createProgram({ name: '空', weeks: 0, daysPerWeek: 0, traineeId: trainee.id }),
      createdAt: '',
      updatedAt: '',
    } as Program;
    const s = makeSession(trainee.id, '2026-11-02', [makeSet()], {}, 'unknown');
    const md = toAiMarkdown({
      t,
      trainee,
      sessions: [s],
      programs: [program],
      exercise,
      options: { formula: 'brzycki', useRpe: false },
      displayUnit: 'lb',
      exportedAt: 'now',
      from: '2026-11-03',
      to: '2026-11-30',
    });
    expect(md).toContain('e1rm_formula: brzycki\n');
    expect(md).toContain('sex: null, birth_year: null, height_cm: null, bodyweight_kg: null');
    expect(md).toContain('# 訓練紀錄：阿華（—）');
    expect(md).toContain('## 目前課程計畫：空（進度 已完成）');
    expect(md).not.toContain('2026-11-02');
    expect(md).not.toContain('趨勢');
    const all = toAiMarkdown({
      t,
      trainee,
      sessions: [s],
      programs: [],
      exercise,
      options: OPTIONS,
      displayUnit: 'kg',
      exportedAt: 'now',
    });
    expect(all).toContain('| unknown | 1 |');
  });

  it('prepends the prompt', () => {
    expect(aiPrompt(t, 'DATA')).toMatch(/^以下是一位學員的重量訓練紀錄[\s\S]*\n\nDATA$/);
  });
});

describe('file names', () => {
  it('joins safe parts', () => {
    expect(exportFileName([' 小明/阿華:*? ', '', '2026-12-04'], '.csv')).toBe(
      'coachchch_小明阿華_2026-12-04.csv',
    );
    expect(exportFileName(['八週 增肌', 'W1D2'], '.png')).toBe('coachchch_八週-增肌_W1D2.png');
  });
});
