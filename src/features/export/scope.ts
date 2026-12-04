// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { ScheduleScope } from '../../export/schedule';

/** Print route segments → scope: /programs/:id/print/:kind/:target? */
export function scopeFrom(kind: string, targetId: string | undefined): ScheduleScope {
  if (kind === 'week' && targetId) return { kind: 'week', weekId: targetId };
  if (kind === 'day' && targetId) return { kind: 'day', dayId: targetId };
  return { kind: 'program' };
}
