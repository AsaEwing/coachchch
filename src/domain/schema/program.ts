// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import {
  Distance,
  DurationSec,
  EntityBase,
  EquipmentProfileId,
  ExerciseId,
  IsoDate,
  Rpe,
  UuidV7,
  Weight,
} from './common';

export const SetType = z.enum(['warmup', 'working', 'drop', 'failure']);
export type SetType = z.infer<typeof SetType>;

export const PlannedTarget = z
  .object({
    reps: z
      .object({ min: z.number().int().min(0), max: z.number().int().min(0) })
      .refine((r) => r.min <= r.max, { message: 'min must be <= max', path: ['max'] })
      .nullable(),
    load: Weight.nullable(),
    pct1RM: z.number().positive().max(200).nullable(),
    rpe: Rpe.nullable(),
    rir: z.number().int().min(0).nullable(),
    restSec: z.number().int().min(0).nullable(),
    durationSec: DurationSec.nullable().optional(),
    distance: Distance.nullable().optional(),
    note: z.string(),
  })
  .refine((t) => t.load === null || t.pct1RM === null, {
    message: 'load and pct1RM are mutually exclusive',
    path: ['pct1RM'],
  });
export type PlannedTarget = z.infer<typeof PlannedTarget>;

export const PlannedSet = z.object({
  id: UuidV7,
  index: z.number().int().min(1),
  type: SetType,
  target: PlannedTarget,
});
export type PlannedSet = z.infer<typeof PlannedSet>;

export const Slot = z.object({
  id: UuidV7,
  order: z.number().int().min(1),
  exerciseId: ExerciseId,
  supersetGroup: z.string().min(1).nullable(),
  equipmentProfileId: EquipmentProfileId.nullable(),
  note: z.string(),
  sets: z.array(PlannedSet),
});
export type Slot = z.infer<typeof Slot>;

export const ProgramDay = z.object({
  id: UuidV7,
  index: z.number().int().min(1),
  name: z.string(),
  slots: z.array(Slot),
});
export type ProgramDay = z.infer<typeof ProgramDay>;

export const ProgramWeek = z.object({
  id: UuidV7,
  index: z.number().int().min(1),
  note: z.string(),
  days: z.array(ProgramDay),
});
export type ProgramWeek = z.infer<typeof ProgramWeek>;

export const Program = EntityBase.extend({
  traineeId: UuidV7.nullable(),
  isTemplate: z.boolean(),
  name: z.string().min(1),
  startDate: IsoDate.nullable(),
  weeks: z.array(ProgramWeek),
});
export type Program = z.infer<typeof Program>;
