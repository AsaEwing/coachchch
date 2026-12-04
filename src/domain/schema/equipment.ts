// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import { EquipmentProfileId, Timestamps, WeightUnit } from './common';

const Positive = z.number().finite().positive();

const Base = z.object({
  id: EquipmentProfileId,
  ...Timestamps,
  name: z.string().min(1),
  unit: WeightUnit,
});

export const StepProfile = Base.extend({
  mode: z.literal('step'),
  min: z.number().finite().nonnegative(),
  max: Positive,
  step: Positive,
}).refine((p) => p.min <= p.max, { message: 'min must be <= max', path: ['max'] });

export const ListProfile = Base.extend({
  mode: z.literal('list'),
  list: z.array(z.number().finite().nonnegative()).min(1),
});

export const Plate = z.object({ weight: Positive, pairs: z.number().int().min(1) });

export const PlatesProfile = Base.extend({
  mode: z.literal('plates'),
  bar: z.number().finite().nonnegative(),
  plates: z.array(Plate),
});

export const EquipmentProfile = z.discriminatedUnion('mode', [
  StepProfile,
  ListProfile,
  PlatesProfile,
]);
export type EquipmentProfile = z.infer<typeof EquipmentProfile>;
