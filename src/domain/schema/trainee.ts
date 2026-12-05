// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import { EntityBase, EquipmentProfileId, ExerciseId, IsoDate, Weight } from './common';
import { WeeklyMuscleTargets } from './muscle';

export const BodyMetric = z.object({
  date: IsoDate,
  bodyweight: Weight.nullable().optional(),
  bodyFatPct: z.number().min(0).max(100).nullable().optional(),
});

export const Manual1RM = z.object({
  exerciseId: ExerciseId,
  load: Weight,
  date: IsoDate,
  validUntil: IsoDate.nullable().optional(),
});
export type Manual1RM = z.infer<typeof Manual1RM>;

export const EquipmentOverride = z.object({
  exerciseId: ExerciseId,
  equipmentProfileId: EquipmentProfileId,
});

export const Trainee = EntityBase.extend({
  nickname: z.string().min(1),
  sex: z.enum(['M', 'F', 'X']).nullable().optional(),
  birthYear: z.number().int().min(1900).max(2100).nullable().optional(),
  heightCm: z.number().positive().nullable().optional(),
  notes: z.string(),
  archived: z.boolean(),
  bodyMetrics: z.array(BodyMetric),
  manual1RM: z.array(Manual1RM),
  equipmentOverrides: z.array(EquipmentOverride),
  /** Per-trainee weekly muscle set target overrides (M12, Schema v3). */
  weeklyMuscleTargets: WeeklyMuscleTargets.optional(),
});
export type Trainee = z.infer<typeof Trainee>;
