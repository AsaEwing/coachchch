// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Test helpers, excluded from coverage. Fictional data only.
import { uuidv7 } from '../domain/ids';
import type { Program, Slot } from '../domain/schema/program';
import type { Clock } from './clock';
import { CoachchchDB } from './db';
import { Repository } from './repository';

export class FakeClock implements Clock {
  constructor(public time = new Date('2026-12-01T10:00:00Z')) {}
  now() {
    return new Date(this.time);
  }
  advanceDays(days: number) {
    this.time = new Date(this.time.getTime() + days * 86_400_000);
  }
}

export function setup() {
  const db = new CoachchchDB(`test-${uuidv7()}`);
  const clock = new FakeClock();
  return { db, clock, repo: new Repository(db, clock) };
}

export function makeProgram(
  traineeId: string | null,
  slot: Partial<Slot> = {},
): Omit<Program, 'createdAt' | 'updatedAt'> {
  return {
    id: uuidv7(),
    traineeId,
    isTemplate: traineeId === null,
    name: '測試計畫',
    startDate: null,
    weeks: [
      {
        id: uuidv7(),
        index: 1,
        note: '',
        days: [
          {
            id: uuidv7(),
            index: 1,
            name: '下肢',
            slots: [
              {
                id: uuidv7(),
                order: 1,
                exerciseId: 'bb_back_squat',
                supersetGroup: null,
                equipmentProfileId: null,
                note: '',
                sets: [],
                ...slot,
              },
            ],
          },
        ],
      },
    ],
  };
}
