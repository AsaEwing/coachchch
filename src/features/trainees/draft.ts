// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { Trainee } from '../../domain/schema/trainee';
import type { Draft } from '../../storage';

export function newTraineeDraft(id: string): Draft<Trainee> {
  return {
    id,
    nickname: '',
    notes: '',
    archived: false,
    bodyMetrics: [],
    manual1RM: [],
    equipmentOverrides: [],
  };
}

/** Today's local calendar date as YYYY-MM-DD. */
export function todayLocal(now: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}
