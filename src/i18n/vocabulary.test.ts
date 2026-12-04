// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { Equipment, ExerciseCategory, Muscle } from '../domain/schema/library';
import { dictionaries } from './dictionary';
import { categoryKey, equipmentKey, muscleKey } from './vocabulary';

describe('exercise vocabulary', () => {
  const keys = [
    ...Muscle.options.map(muscleKey),
    ...Equipment.options.map(equipmentKey),
    ...ExerciseCategory.options.map(categoryKey),
  ];
  it.each(Object.keys(dictionaries))('%s translates every value', (locale) => {
    const dict = dictionaries[locale as keyof typeof dictionaries];
    for (const key of keys) expect(dict[key], key).toBeTruthy();
  });
  it('slugs values with spaces and dashes', () => {
    expect(muscleKey('lower back')).toBe('muscle.lower_back');
    expect(equipmentKey('e-z curl bar')).toBe('exerciseEquipment.e_z_curl_bar');
  });
});
