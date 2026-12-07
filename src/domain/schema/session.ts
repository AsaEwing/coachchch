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
  IsoDateTime,
  Rpe,
  UuidV7,
  Weight,
} from './common';
import { SetType } from './program';

const Performance = z.object({
  reps: z.number().int().min(0).nullable(),
  load: Weight.nullable(),
  rpe: Rpe.nullable(),
  rir: z.number().int().min(0).nullable().optional(),
  durationSec: DurationSec.nullable().optional(),
  distance: Distance.nullable().optional(),
});

export const LoggedSet = z.object({
  id: UuidV7,
  plannedSetId: UuidV7.nullable(),
  type: SetType,
  /** Snapshot of the plan at logging time. */
  target: Performance.nullable(),
  actual: Performance,
  completed: z.boolean(),
  completedAt: IsoDateTime.nullable(),
  note: z.string(),
});
export type LoggedSet = z.infer<typeof LoggedSet>;

export const SessionEntry = z.object({
  id: UuidV7,
  slotId: UuidV7.nullable(),
  exerciseId: ExerciseId,
  substitutedFrom: ExerciseId.nullable(),
  supersetGroup: z.string().min(1).nullable(),
  equipmentProfileId: EquipmentProfileId.nullable(),
  restSecOverride: z.number().int().min(0).nullable().optional(),
  sets: z.array(LoggedSet),
});
export type SessionEntry = z.infer<typeof SessionEntry>;

export const Session = EntityBase.extend({
  traineeId: UuidV7,
  programId: UuidV7.nullable(),
  weekId: UuidV7.nullable(),
  dayId: UuidV7.nullable(),
  title: z.string().optional(),
  date: IsoDate,
  startedAt: IsoDateTime.nullable(),
  endedAt: IsoDateTime.nullable(),
  durationMin: z.number().int().min(0).optional(),
  status: z.enum(['planned', 'in_progress', 'completed', 'skipped']),
  bodyweight: Weight.nullable(),
  restSecOverride: z.number().int().min(0).nullable().optional(),
  note: z.string(),
  entries: z.array(SessionEntry),
});
export type Session = z.infer<typeof Session>;
