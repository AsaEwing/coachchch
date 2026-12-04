// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { makeSession, makeTrainee, T0 } from './test-fixtures';
import {
  filterAndSortTrainees,
  lastSessionDates,
  latestBodyweight,
  upsertBodyweight,
} from './trainee-ops';

const kg = (value: number) => ({ value, unit: 'kg' as const });

describe('bodyweight', () => {
  it('adds, replaces and clears the weight of a date', () => {
    let t = makeTrainee({
      bodyMetrics: [{ date: '2026-12-01', bodyweight: kg(70), bodyFatPct: 20 }],
    });
    t = upsertBodyweight(t, '2026-11-20', kg(71));
    expect(t.bodyMetrics.map((m) => m.date)).toEqual(['2026-11-20', '2026-12-01']);
    t = upsertBodyweight(t, '2026-12-01', kg(69));
    expect(t.bodyMetrics[1]).toEqual({ date: '2026-12-01', bodyweight: kg(69), bodyFatPct: 20 });
    expect(latestBodyweight(t)).toEqual({ date: '2026-12-01', weight: kg(69) });
    t = upsertBodyweight(t, '2026-12-01', null);
    expect(t.bodyMetrics[1]).toEqual({ date: '2026-12-01', bodyweight: null, bodyFatPct: 20 });
    expect(latestBodyweight(t)).toEqual({ date: '2026-11-20', weight: kg(71) });
    t = upsertBodyweight(t, '2026-11-20', null);
    expect(t.bodyMetrics).toHaveLength(1);
    expect(upsertBodyweight(t, '2026-01-01', null).bodyMetrics).toHaveLength(1);
    expect(latestBodyweight(makeTrainee())).toBeNull();
  });
});

describe('trainee list', () => {
  const a = makeTrainee({ nickname: '小明' });
  const b = makeTrainee({ nickname: 'Amy Lin' });
  const c = makeTrainee({ nickname: '阿華' });
  const dates = lastSessionDates([
    makeSession(a.id, '2026-11-01', []),
    makeSession(a.id, '2026-11-05', []),
    makeSession(a.id, '2026-11-03', []),
    makeSession(b.id, '2026-12-01', []),
    makeSession(c.id, '2026-12-30', [], { deletedAt: T0 }),
  ]);
  it('sorts by latest session, then nickname', () => {
    expect(dates.get(a.id)).toBe('2026-11-05');
    expect(filterAndSortTrainees([c, a, b], dates).map((t) => t.nickname)).toEqual([
      'Amy Lin',
      '小明',
      '阿華',
    ]);
    const d = makeTrainee({ nickname: 'Zed' });
    const e = makeTrainee({ nickname: 'Ann' });
    expect(filterAndSortTrainees([d, e], dates).map((t) => t.nickname)).toEqual(['Ann', 'Zed']);
  });
  it('filters by nickname ignoring case and spaces', () => {
    expect(filterAndSortTrainees([a, b, c], dates, 'amylin')).toEqual([b]);
  });
});
