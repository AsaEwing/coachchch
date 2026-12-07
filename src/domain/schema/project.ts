// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import { IsoDateTime } from './common';
import { EquipmentProfile } from './equipment';
import { Exercise } from './exercise';
import { ImportAlias } from './import-alias';
import { Program } from './program';
import { Session } from './session';
import { Settings } from './settings';
import { Trainee } from './trainee';

export const CURRENT_SCHEMA_VERSION = 4;
export const SCHEMA_URL = 'https://coachchch.hui.art/schema/coachchch.v4.schema.json';

export const ProjectFile = z.object({
  $schema: z.string().optional(),
  format: z.literal('coachchch'),
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  appVersion: z.string(),
  scope: z.enum(['project', 'trainee']),
  exportedAt: IsoDateTime,
  exportedBy: z.object({ mode: z.enum(['coach', 'solo']), name: z.string() }),
  settings: Settings,
  equipmentProfiles: z.array(EquipmentProfile),
  customExercises: z.array(Exercise),
  importAliases: z.array(ImportAlias).default([]),
  trainees: z.array(Trainee),
  programs: z.array(Program),
  sessions: z.array(Session),
  meta: z.object({ lastExportAt: IsoDateTime.nullable() }),
});
export type ProjectFile = z.infer<typeof ProjectFile>;
