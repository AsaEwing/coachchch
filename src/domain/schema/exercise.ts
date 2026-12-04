// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import { EquipmentProfileId, ExerciseId, IsoDateTime, Timestamps } from './common';

export const LocalizedName = z
  .object({ 'zh-TW': z.string().min(1).optional(), en: z.string().min(1).optional() })
  .refine((n) => n['zh-TW'] !== undefined || n.en !== undefined, 'At least one name is required');

export const LoadType = z.enum(['load', 'bodyweight', 'bw_plus', 'assisted', 'time', 'distance']);
export type LoadType = z.infer<typeof LoadType>;

export const Exercise = z.object({
  id: ExerciseId,
  ...Timestamps,
  name: LocalizedName,
  primaryMuscles: z.array(z.string()),
  secondaryMuscles: z.array(z.string()),
  equipment: z.array(z.string()),
  mechanic: z.enum(['compound', 'isolation']).nullable(),
  loadType: LoadType,
  defaultEquipmentProfileId: EquipmentProfileId.nullable(),
  unilateral: z.boolean(),
  reportedAt: IsoDateTime.nullable(),
});
export type Exercise = z.infer<typeof Exercise>;
