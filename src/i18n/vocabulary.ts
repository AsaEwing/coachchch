// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { Equipment, ExerciseCategory, Muscle } from '../domain/schema/library';
import type { MessageKey } from './dictionary';

/** `lower back` → `lower_back`, `e-z curl bar` → `e_z_curl_bar`. */
const slug = (value: string) => value.replace(/[^a-z0-9]+/g, '_');

export const muscleKey = (m: Muscle) => `muscle.${slug(m)}` as MessageKey;
export const equipmentKey = (e: Equipment) => `exerciseEquipment.${slug(e)}` as MessageKey;
export const categoryKey = (c: ExerciseCategory) => `exerciseCategory.${slug(c)}` as MessageKey;
