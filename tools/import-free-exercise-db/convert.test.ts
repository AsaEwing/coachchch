// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  convertAll,
  convertExercise,
  defaultEquipmentProfile,
  defaultLoadType,
  toSnakeId,
  type SourceExercise,
} from './convert';

const SHA = 'f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5';
function src(over: Partial<SourceExercise> & { id: string }): SourceExercise {
  return {
    name: over.id.replace(/_/g, ' '),
    force: 'push',
    level: 'beginner',
    mechanic: 'compound',
    equipment: 'barbell',
    primaryMuscles: ['quadriceps'],
    secondaryMuscles: [],
    instructions: ['Stand up.'],
    category: 'strength',
    ...over,
  };
}

describe('toSnakeId', () => {
  it('lowercases and collapses separators', () => {
    expect(toSnakeId('Barbell_Squat')).toBe('barbell_squat');
    expect(toSnakeId('3_4_Sit-Up')).toBe('3_4_sit_up');
    expect(toSnakeId('Dips_-_Chest_Version_')).toBe('dips_chest_version');
  });
});

describe('defaults', () => {
  it('derives load types', () => {
    expect(defaultLoadType(src({ id: 'a', category: 'cardio' }))).toBe('time');
    expect(defaultLoadType(src({ id: 'a', category: 'stretching' }))).toBe('time');
    expect(defaultLoadType(src({ id: 'a', equipment: 'body only' }))).toBe('bodyweight');
    expect(defaultLoadType(src({ id: 'a', equipment: 'bands' }))).toBe('bodyweight');
    expect(defaultLoadType(src({ id: 'a' }))).toBe('load');
  });
  it('derives equipment profiles', () => {
    expect(defaultEquipmentProfile(src({ id: 'a' }))).toBe('builtin:kg_barbell');
    expect(defaultEquipmentProfile(src({ id: 'a', equipment: 'dumbbell' }))).toBe(
      'builtin:kg_dumbbell',
    );
    expect(defaultEquipmentProfile(src({ id: 'a', equipment: 'cable' }))).toBe('builtin:machine');
    expect(defaultEquipmentProfile(src({ id: 'a', equipment: 'machine' }))).toBe('builtin:machine');
    expect(defaultEquipmentProfile(src({ id: 'a', equipment: 'e-z curl bar' }))).toBeNull();
    expect(defaultEquipmentProfile(src({ id: 'a', equipment: null }))).toBeNull();
  });
});

describe('convertExercise', () => {
  it('converts an uncurated record to the more tier', () => {
    const e = convertExercise(src({ id: 'Barbell_Squat', equipment: null, force: null }), SHA);
    expect(e).toMatchObject({
      id: 'barbell_squat',
      tier: 'more',
      name: { en: 'Barbell Squat' },
      equipment: [],
      force: null,
      unilateral: false,
      source: { name: 'free-exercise-db', id: 'Barbell_Squat', commit: SHA },
    });
  });
  it('applies curation overrides', () => {
    const e = convertExercise(src({ id: 'Pullups', equipment: 'body only' }), SHA, {
      sourceId: 'Pullups',
      id: 'bw_pull_up',
      zh: '引體向上',
      loadType: 'bw_plus',
      unilateral: true,
      equipmentProfileId: null,
    });
    expect(e).toMatchObject({
      id: 'bw_pull_up',
      tier: 'default',
      name: { 'zh-TW': '引體向上', en: 'Pullups' },
      loadType: 'bw_plus',
      unilateral: true,
      defaultEquipmentProfileId: null,
    });
  });
});

describe('convertAll', () => {
  const sources = [src({ id: 'Zed' }), src({ id: 'Alpha' })];
  it('sorts by id', () => {
    expect(convertAll(sources, SHA, []).map((e) => e.id)).toEqual(['alpha', 'zed']);
  });
  it('rejects unknown curated sources, duplicate ids and retired ids', () => {
    expect(() => convertAll(sources, SHA, [{ sourceId: 'Nope', id: 'x', zh: '叉' }])).toThrow(
      /Nope/,
    );
    expect(() => convertAll(sources, SHA, [{ sourceId: 'Zed', id: 'alpha', zh: '甲' }])).toThrow(
      /Duplicate/,
    );
    expect(() => convertAll(sources, SHA, [], ['zed'])).toThrow(/Retired/);
  });
});
