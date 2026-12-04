// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { z } from 'zod';
import { WeightUnit } from './common';

export const Settings = z.object({
  locale: z.enum(['zh-TW', 'en']),
  displayUnit: WeightUnit,
  pctRounding: z.enum(['floor', 'nearest']),
  e1rmFormula: z.enum(['epley', 'brzycki']),
  e1rmUseRpe: z.boolean(),
  backupReminderDays: z.number().int().min(1),
});
export type Settings = z.infer<typeof Settings>;

export const DEFAULT_SETTINGS: Settings = {
  locale: 'zh-TW',
  displayUnit: 'kg',
  pctRounding: 'floor',
  e1rmFormula: 'epley',
  e1rmUseRpe: true,
  backupReminderDays: 7,
};
