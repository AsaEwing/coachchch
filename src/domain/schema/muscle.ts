// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';

/** The 15 canonical muscle groups used for weekly volume analysis (M12). */
export const MUSCLE_GROUPS = [
  'chest',
  'back',
  'shoulders',
  'quadriceps',
  'glutes',
  'hamstrings',
  'biceps',
  'triceps',
  'abdominals',
  'calves',
  'lower_back',
  'adductors',
  'abductors',
  'forearms',
  'traps',
] as const;

export const MuscleGroup = z.enum(MUSCLE_GROUPS);
export type MuscleGroup = z.infer<typeof MuscleGroup>;

/** Partial map of weekly target working sets per muscle group (0–40). */
export const WeeklyMuscleTargets = z.partialRecord(MuscleGroup, z.number().int().min(0).max(40));
export type WeeklyMuscleTargets = z.infer<typeof WeeklyMuscleTargets>;
