// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import { EntityBase, ExerciseId } from './common';

export const ImportSource = z.enum(['hevy', 'gymwork']);
export type ImportSource = z.infer<typeof ImportSource>;

/** Project-wide mapping from a normalized external exercise name to a coachchch exercise id (schema v4). */
export const ImportAlias = EntityBase.extend({
  source: ImportSource,
  externalName: z.string().min(1),
  exerciseId: ExerciseId,
});
export type ImportAlias = z.infer<typeof ImportAlias>;
