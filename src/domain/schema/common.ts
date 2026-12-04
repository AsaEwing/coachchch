// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';

// Disable Zod v4 JIT (`new Function`) so strict `script-src 'self'` CSP never triggers eval violations (§12).
z.config({ jitless: true });
import { SNAKE_ID_RE, UUID_V7_RE } from '../ids';

export const UuidV7 = z.string().regex(UUID_V7_RE, 'Expected a UUID v7');
export const IsoDateTime = z.iso.datetime({ offset: true });
export const IsoDate = z.iso.date();

export const BUILTIN_PREFIX = 'builtin:';
export const CUSTOM_PREFIX = 'custom:';

/** `bb_back_squat` (built-in) or `custom:<uuidv7>`. */
export const ExerciseId = z
  .string()
  .refine(
    (v) =>
      SNAKE_ID_RE.test(v) ||
      (v.startsWith(CUSTOM_PREFIX) && UUID_V7_RE.test(v.slice(CUSTOM_PREFIX.length))),
    'Expected a built-in snake_case id or custom:<uuidv7>',
  );

/** `builtin:<snake_case>` or a UUID v7. */
export const EquipmentProfileId = z
  .string()
  .refine(
    (v) =>
      UUID_V7_RE.test(v) ||
      (v.startsWith(BUILTIN_PREFIX) && SNAKE_ID_RE.test(v.slice(BUILTIN_PREFIX.length))),
    'Expected builtin:<snake_case> or a UUID v7',
  );

export const WeightUnit = z.enum(['kg', 'lb']);
export const Weight = z.object({
  value: z.number().finite().nonnegative(),
  unit: WeightUnit,
});

export const DistanceUnit = z.enum(['m', 'km', 'mi']);
export const Distance = z.object({
  value: z.number().finite().nonnegative(),
  unit: DistanceUnit,
});

/** Whole seconds, for time and distance exercises. */
export const DurationSec = z.number().int().min(0);

export const Rpe = z.number().min(1).max(10);

export const Timestamps = {
  createdAt: IsoDateTime,
  updatedAt: IsoDateTime,
  deletedAt: IsoDateTime.nullable().optional(),
};

export const EntityBase = z.object({ id: UuidV7, ...Timestamps });
