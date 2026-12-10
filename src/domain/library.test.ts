// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import {
  exerciseName,
  flattenAliases,
  normalizeForSearch,
  searchExercises,
  validateLibraryAliases,
} from './library';
import { LibraryExercise } from './schema/library';

const SHA = 'f00c92c7dcf1216a928a52c3706c7ce8e2f71ed5';
function ex(over: Partial<LibraryExercise> & { id: string }): LibraryExercise {
  return {
    tier: 'more',
    name: { en: over.id },
    primaryMuscles: [],
    secondaryMuscles: [],
    equipment: [],
    mechanic: null,
    force: null,
    level: 'beginner',
    category: 'strength',
    loadType: 'load',
    defaultEquipmentProfileId: null,
    unilateral: false,
    instructions: { en: [] },
    source: { name: 'free-exercise-db', id: over.id, commit: SHA },
    ...over,
  };
}

const squat = ex({
  id: 'bb_back_squat',
  tier: 'default',
  name: { 'zh-TW': '槓鈴背蹲舉', en: 'Barbell Squat' },
  primaryMuscles: ['quadriceps'],
  secondaryMuscles: ['glutes'],
  equipment: ['barbell'],
});
const bench = ex({
  id: 'db_bench_press',
  tier: 'default',
  name: { 'zh-TW': '啞鈴臥推', en: 'Dumbbell Bench Press' },
  aliases: { 'zh-TW': ['平躺啞鈴胸推'], en: ['Flat DB Press'] },
  primaryMuscles: ['chest'],
  equipment: ['dumbbell'],
});
const frontSquat = ex({
  id: 'front_squat',
  name: { en: 'Front Squat' },
  primaryMuscles: ['quadriceps'],
});
const squatJump = ex({ id: 'squat_jump', name: { en: 'Squat Jump' } });
const all = [frontSquat, squatJump, squat, bench];

describe('normalizeForSearch', () => {
  it('folds case, full width and separators', () => {
    expect(normalizeForSearch('ＤＢ  Bench-Press（窄）')).toBe('dbbenchpress窄');
  });
});

describe('flattenAliases', () => {
  it('handles undefined, flat arrays, and localized maps', () => {
    expect(flattenAliases(undefined)).toEqual([]);
    expect(flattenAliases(['機械式臥推'])).toEqual(['機械式臥推']);
    expect(flattenAliases({ 'zh-TW': ['機械式臥推'] })).toEqual(['機械式臥推']);
    expect(flattenAliases({ en: ['Chest Press Machine'] })).toEqual(['Chest Press Machine']);
    expect(flattenAliases({ 'zh-TW': ['機械式臥推'], en: ['Chest Press Machine'] })).toEqual([
      '機械式臥推',
      'Chest Press Machine',
    ]);
  });
});

describe('searchExercises', () => {
  it('returns everything, default tier first, for an empty query', () => {
    expect(searchExercises(all, '').map((e) => e.id)).toEqual([
      'bb_back_squat',
      'db_bench_press',
      'front_squat',
      'squat_jump',
    ]);
  });
  it('matches partial Chinese and English names and aliases', () => {
    expect(searchExercises(all, '臥推')).toEqual([bench]);
    expect(searchExercises(all, 'BENCH')).toEqual([bench]);
    expect(searchExercises(all, '平躺啞鈴胸推')).toEqual([bench]);
    expect(searchExercises(all, 'flat db')).toEqual([bench]);
    expect(searchExercises(all, 'xyz')).toEqual([]);
  });
  it('ranks prefix matches above substring matches within a tier', () => {
    expect(searchExercises(all, 'squat').map((e) => e.id)).toEqual([
      'bb_back_squat',
      'squat_jump',
      'front_squat',
    ]);
  });
  it('filters by muscle (primary or secondary), equipment and tier', () => {
    expect(searchExercises(all, '', { muscle: 'glutes' })).toEqual([squat]);
    expect(searchExercises(all, '', { muscle: 'quadriceps' })).toEqual([squat, frontSquat]);
    expect(searchExercises(all, '', { equipment: 'dumbbell' })).toEqual([bench]);
    expect(searchExercises(all, '', { tier: 'more' })).toEqual([frontSquat, squatJump]);
  });
});

describe('exerciseName', () => {
  it('uses zh-TW when present and falls back to English', () => {
    expect(exerciseName(squat, 'zh-TW')).toBe('槓鈴背蹲舉');
    expect(exerciseName(squat, 'en')).toBe('Barbell Squat');
    expect(exerciseName(frontSquat, 'zh-TW')).toBe('Front Squat');
    const zhOnly = { id: 'custom:x', name: { 'zh-TW': '自訂動作' } };
    expect(exerciseName(zhOnly, 'en')).toBe('自訂動作');
    expect(exerciseName({ id: 'custom:y', name: {} }, 'en')).toBe('custom:y');
    const searchable = {
      ...zhOnly,
      tier: 'default' as const,
      primaryMuscles: [],
      secondaryMuscles: [],
      equipment: [],
    };
    expect(searchExercises([searchable], '自訂')).toHaveLength(1);
  });

  it('displays the original name for single-language custom exercises in the other locale', () => {
    const customZhOnly = {
      id: 'custom:01J00000000000000000000001',
      name: { 'zh-TW': '地雷管單臂推' },
    };
    const customEnOnly = { id: 'custom:01J00000000000000000000002', name: { en: 'Sled Push' } };
    expect(exerciseName(customZhOnly, 'en')).toBe('地雷管單臂推');
    expect(exerciseName(customZhOnly, 'zh-TW')).toBe('地雷管單臂推');
    expect(exerciseName(customEnOnly, 'zh-TW')).toBe('Sled Push');
    expect(exerciseName(customEnOnly, 'en')).toBe('Sled Push');
  });
});

describe('LibraryExercise schema', () => {
  it('requires a zh-TW name in the default tier', () => {
    expect(LibraryExercise.safeParse({ ...frontSquat, tier: 'default' }).success).toBe(false);
    expect(LibraryExercise.safeParse(squat).success).toBe(true);
  });

  it('validates aliases and supports coachchch CC0 source with zh-TW instructions', () => {
    expect(LibraryExercise.safeParse(bench).success).toBe(true);
    expect(LibraryExercise.safeParse({ ...squat, aliases: { 'zh-TW': [''] } }).success).toBe(false);
    expect(LibraryExercise.safeParse({ ...squat, aliases: { 'zh-TW': ['   '] } }).success).toBe(
      false,
    );
    expect(
      LibraryExercise.safeParse({ ...squat, aliases: { 'zh-TW': ['深蹲', '深蹲'] } }).success,
    ).toBe(false);

    const authored = ex({
      id: 'cable_one_arm_lateral_raise',
      tier: 'default',
      name: { 'zh-TW': '單臂繩索側平舉', en: 'Single-Arm Cable Lateral Raise' },
      aliases: { 'zh-TW': ['單臂滑輪側平舉'] },
      instructions: { 'zh-TW': ['步驟一'], en: ['Step 1'] },
      source: { name: 'coachchch', license: 'CC0-1.0' },
    });
    expect(LibraryExercise.safeParse(authored).success).toBe(true);
  });
});

describe('validateLibraryAliases', () => {
  it('passes valid non-colliding aliases and flags empty, duplicate, and colliding entries', () => {
    expect(validateLibraryAliases([squat, bench, frontSquat])).toEqual([]);

    const errors = validateLibraryAliases([
      {
        id: 'ex_1',
        name: { 'zh-TW': '坐姿胸推機', en: 'Machine Bench Press' },
        aliases: { 'zh-TW': ['機械式臥推', '機械式 臥推', '', '（）'] },
      },
      {
        id: 'ex_2',
        name: { en: 'Machine Bench Press' },
        aliases: { 'zh-TW': ['坐姿胸推機', '機械式臥推'], en: ['Flat DB Press'] },
      },
      {
        id: 'ex_3',
        name: { 'zh-TW': '啞鈴臥推' },
        aliases: { en: ['flat db press'] },
      },
    ]);
    expect(errors).toEqual([
      'ex_1: duplicate zh-TW alias "機械式 臥推"',
      'ex_1: empty zh-TW alias ""',
      'ex_1: empty zh-TW alias "（）"',
      'ex_2: zh-TW alias "坐姿胸推機" collides with official name of ex_1',
      'ex_2: zh-TW alias "機械式臥推" collides with alias "機械式臥推" of ex_1',
      'ex_3: en alias "flat db press" collides with alias "Flat DB Press" of ex_2',
    ]);
  });
});
