// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import { WeightUnit } from './common';

export const AppMode = z.enum(['coach', 'solo']);
export type AppMode = z.infer<typeof AppMode>;

export const Settings = z.object({
  /** Coach mode or solo mode (§4.1). Optional so older v1 files stay valid. */
  mode: AppMode.optional(),
  /** Coach or user name, written to exportedBy.name and the export file name. */
  ownerName: z.string().optional(),
  locale: z.enum(['zh-TW', 'en']),
  displayUnit: WeightUnit,
  pctRounding: z.enum(['floor', 'nearest']),
  e1rmFormula: z.enum(['epley', 'brzycki']),
  e1rmUseRpe: z.boolean(),
  /** Days before the overdue-backup banner; null turns it off (§5.6 SE-3). */
  backupReminderDays: z.number().int().min(1).max(30).nullable(),
});
export type Settings = z.infer<typeof Settings>;

export const DEFAULT_SETTINGS: Settings = {
  mode: 'coach',
  locale: 'zh-TW',
  displayUnit: 'kg',
  pctRounding: 'floor',
  e1rmFormula: 'epley',
  e1rmUseRpe: true,
  backupReminderDays: 7,
};
