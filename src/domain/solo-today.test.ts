// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { createProgram, newSlot } from './program-ops';
import type { Program } from './schema/program';
import type { Session } from './schema/session';
import {
  computeWeekCheckStrip,
  estimateWorkoutMinutes,
  lastTrainedDateForDay,
  recentCompletedSessions,
  resolveActiveProgram,
  resolveNextWorkoutDay,
  resolveSoloTrainee,
} from './solo-today';
import { makeSession, makeSet, makeTrainee, T0 } from './test-fixtures';

const TRAINEE_ID = '01900000-0000-7000-8000-000000000099';
const ID_A = '01900000-0000-7000-8000-000000000001';
const ID_B = '01900000-0000-7000-8000-000000000002';
const ID_C = '01900000-0000-7000-8000-000000000003';

function twoDayProgram(overrides: Partial<Program> = {}): Program {
  const draft = createProgram({
    name: '測試課表',
    weeks: 1,
    daysPerWeek: 2,
    traineeId: TRAINEE_ID,
  });
  draft.weeks[0]!.days[0]!.name = '推日';
  draft.weeks[0]!.days[0]!.slots = [newSlot(1, 'bb_bench_press')];
  draft.weeks[0]!.days[1]!.name = '拉日';
  draft.weeks[0]!.days[1]!.slots = [newSlot(1, 'bb_back_squat')];
  return {
    ...draft,
    createdAt: T0,
    updatedAt: T0,
    ...overrides,
  };
}

function sess(date: string, over: Partial<Session> = {}): Session {
  return makeSession(TRAINEE_ID, date, [makeSet()], over);
}

describe('resolveSoloTrainee', () => {
  it('prefers stored preferredId when live, else first non-archived, else archived, else null', () => {
    const t1 = makeTrainee({ id: ID_A, nickname: '甲', archived: true });
    const t2 = makeTrainee({ id: ID_B, nickname: '乙', archived: false });
    const t3 = makeTrainee({ id: ID_C, nickname: '丙', deletedAt: '2026-12-01T00:00:00.000Z' });

    expect(resolveSoloTrainee([], ID_A)).toBeNull();
    expect(resolveSoloTrainee([t3], ID_C)).toBeNull();
    expect(resolveSoloTrainee([t1, t2, t3], ID_A)?.id).toBe(ID_A);
    expect(resolveSoloTrainee([t1, t2, t3], ID_C)?.id).toBe(ID_B);
    expect(resolveSoloTrainee([t1, t2, t3], null)?.id).toBe(ID_B);
    expect(resolveSoloTrainee([t1])?.id).toBe(ID_A);
  });
});

describe('resolveActiveProgram', () => {
  it('picks the program from the most recent live session regardless of status, and editing an old program does not switch it', () => {
    const oldProg = twoDayProgram({
      id: ID_A,
      name: '舊課表',
      createdAt: '2026-10-01T00:00:00.000Z',
      // Edited recently (e.g. user updated a note on an old program)
      updatedAt: '2026-12-05T12:00:00.000Z',
    });
    const currentProg = twoDayProgram({
      id: ID_B,
      name: '目前課表',
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-11-01T00:00:00.000Z',
    });
    const templateProg = twoDayProgram({
      id: ID_C,
      isTemplate: true,
      traineeId: null,
      createdAt: '2026-12-05T00:00:00.000Z',
    });

    const olderSession = sess('2026-11-10', {
      id: '01900000-0000-7000-8000-000000000101',
      programId: oldProg.id,
      status: 'completed',
    });
    const recentSession = sess('2026-12-04', {
      id: '01900000-0000-7000-8000-000000000102',
      programId: currentProg.id,
      status: 'in_progress',
      endedAt: null,
    });
    const deletedSession = sess('2026-12-05', {
      id: '01900000-0000-7000-8000-000000000103',
      programId: oldProg.id,
      deletedAt: '2026-12-05T01:00:00.000Z',
    });

    expect(
      resolveActiveProgram(
        [oldProg, currentProg, templateProg],
        [olderSession, recentSession, deletedSession],
      )?.id,
    ).toBe(currentProg.id);
  });

  it('falls back to most recently created non-template program when no matching sessions exist', () => {
    const p1 = twoDayProgram({
      id: ID_A,
      createdAt: '2026-11-01T00:00:00.000Z',
      updatedAt: '2026-12-05T00:00:00.000Z',
    });
    const p2 = twoDayProgram({
      id: ID_B,
      createdAt: '2026-11-15T00:00:00.000Z',
      updatedAt: '2026-11-15T00:00:00.000Z',
    });
    const p3 = twoDayProgram({
      id: ID_C,
      createdAt: '2026-11-15T00:00:00.000Z',
      updatedAt: '2026-11-15T00:00:00.000Z',
    });
    const freeSession = sess('2026-12-05', { programId: null, dayId: null });

    expect(resolveActiveProgram([], [])).toBeNull();
    expect(resolveActiveProgram([p1, p2], [freeSession])?.id).toBe(p2.id);
    // Tie-break by id descending when createdAt matches
    expect(resolveActiveProgram([p2, p3], [])?.id).toBe(p3.id);
  });

  it('switches naturally when the user starts a session on another program via swap day', () => {
    const p1 = twoDayProgram({ id: ID_A });
    const p2 = twoDayProgram({ id: ID_B });
    const s1 = sess('2026-12-05', {
      id: '01900000-0000-7000-8000-000000000201',
      programId: p1.id,
      startedAt: '2026-12-05T08:00:00.000Z',
      endedAt: '2026-12-05T09:00:00.000Z',
    });
    const s2 = sess('2026-12-05', {
      id: '01900000-0000-7000-8000-000000000202',
      programId: p2.id,
      startedAt: '2026-12-05T10:00:00.000Z',
      endedAt: null,
      status: 'in_progress',
    });
    expect(resolveActiveProgram([p1, p2], [s1, s2])?.id).toBe(p2.id);
  });
});

describe('resolveNextWorkoutDay & lastTrainedDateForDay', () => {
  it('returns null for a program with zero days', () => {
    const empty = twoDayProgram({ weeks: [] });
    expect(resolveNextWorkoutDay(empty, [])).toBeNull();
  });

  it('starts at W1D1 when no completed sessions exist, advances to next day, and wraps back to W1D1 with incremented cycle', () => {
    const prog = twoDayProgram();
    const d1 = prog.weeks[0]!.days[0]!.id;
    const d2 = prog.weeks[0]!.days[1]!.id;

    expect(resolveNextWorkoutDay(prog, [])).toMatchObject({
      weekIndex: 1,
      dayIndex: 1,
      dayId: d1,
      cycle: 1,
      wrapped: false,
      lastTrainedDate: null,
    });

    const s1 = sess('2026-12-01', {
      id: '01900000-0000-7000-8000-000000000301',
      programId: prog.id,
      dayId: d1,
      status: 'completed',
    });
    expect(resolveNextWorkoutDay(prog, [s1])).toMatchObject({
      weekIndex: 1,
      dayIndex: 2,
      dayId: d2,
      cycle: 1,
      wrapped: false,
      lastTrainedDate: null,
    });

    const s2 = sess('2026-12-03', {
      id: '01900000-0000-7000-8000-000000000302',
      programId: prog.id,
      dayId: d2,
      status: 'completed',
    });
    expect(resolveNextWorkoutDay(prog, [s1, s2])).toMatchObject({
      weekIndex: 1,
      dayIndex: 1,
      dayId: d1,
      cycle: 2,
      wrapped: true,
      lastTrainedDate: '2026-12-01',
    });

    const sUnknown = sess('2026-12-05', {
      id: '01900000-0000-7000-8000-000000000303',
      programId: prog.id,
      dayId: '01900000-0000-7000-8000-000000000999',
      status: 'completed',
    });
    expect(resolveNextWorkoutDay(prog, [s1, s2, sUnknown])).toMatchObject({
      dayId: d1,
      wrapped: false,
    });

    expect(lastTrainedDateForDay([s1, s2], prog.id, d2)).toBe('2026-12-03');
    expect(
      lastTrainedDateForDay([s1, s2], prog.id, '01900000-0000-7000-8000-000000000999'),
    ).toBeNull();
  });
});

describe('estimateWorkoutMinutes', () => {
  it('returns 0 for empty day and rounds non-empty workouts to nearest 5 minutes', () => {
    expect(estimateWorkoutMinutes({ id: ID_A, index: 1, name: '空', slots: [] })).toBe(0);
    const prog = twoDayProgram();
    const day = prog.weeks[0]!.days[0]!;
    expect(estimateWorkoutMinutes(day, 90)).toBe(5);
    const timedDay = {
      ...day,
      slots: Array.from({ length: 5 }, (_, idx) => ({
        ...day.slots[0]!,
        id: `01900000-0000-7000-8000-00000000040${idx}`,
        sets: Array.from({ length: 4 }, (_, sIdx) => ({
          ...day.slots[0]!.sets[0]!,
          id: `01900000-0000-7000-8000-0000000005${idx}${sIdx}`,
          target: {
            ...day.slots[0]!.sets[0]!.target,
            durationSec: 60,
            restSec: 120,
          },
        })),
      })),
    };
    expect(estimateWorkoutMinutes(timedDay)).toBe(65);
  });
});

describe('computeWeekCheckStrip & recentCompletedSessions', () => {
  it('marks Monday–Sunday completed days, highlights today, and totals weekly volume', () => {
    const trainee = makeTrainee({ id: TRAINEE_ID });
    const monSession = sess('2026-11-30', {
      id: '01900000-0000-7000-8000-000000000601',
      status: 'completed',
    });
    const satSession = sess('2026-12-05', {
      id: '01900000-0000-7000-8000-000000000602',
      endedAt: '2026-12-05T12:00:00.000Z',
      status: 'completed',
    });
    const lastWeek = sess('2026-11-29', {
      id: '01900000-0000-7000-8000-000000000603',
      status: 'completed',
    });
    const sameDateOlder = sess('2026-12-05', {
      id: '01900000-0000-7000-8000-000000000600',
      startedAt: null,
      endedAt: null,
      createdAt: '2026-12-05T00:00:00.000Z',
      status: 'completed',
    });
    const sameDateExactTime: Session = {
      ...sameDateOlder,
      id: '01900000-0000-7000-8000-000000000599',
    };

    const summary = computeWeekCheckStrip({
      sessions: [monSession, satSession, lastWeek],
      today: '2026-12-05',
      trainee,
      displayUnit: 'kg',
      exerciseInfo: () => ({ loadType: 'load' }),
    });

    expect(summary.weekStart).toBe('2026-11-30');
    expect(summary.weekEnd).toBe('2026-12-06');
    expect(summary.days).toHaveLength(7);
    expect(summary.days[0]).toMatchObject({ date: '2026-11-30', done: true, isToday: false });
    expect(summary.days[5]).toMatchObject({ date: '2026-12-05', done: true, isToday: true });
    expect(summary.completedSessions).toBe(2);
    expect(summary.trainedToday).toBe(true);
    expect(summary.totalVolume).toBeGreaterThan(0);

    const recent = recentCompletedSessions(
      [monSession, satSession, lastWeek, sameDateOlder, sameDateExactTime],
      3,
    );
    expect(recent.map((s) => s.id)).toEqual([
      satSession.id,
      sameDateOlder.id,
      sameDateExactTime.id,
    ]);
  });
});
