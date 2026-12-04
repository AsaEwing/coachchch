// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Set, rep, intensity, rest and warmup prescription rules (§5.3 PG-5, PG-11).
import { uuidv7 } from '../ids';
import type { IdGen } from '../program-ops';
import type { PlannedSet } from '../schema/program';
import type { SlotRole, WizardDuration, WizardExperience, WizardGoal } from './schema';

export interface SlotPrescription {
  warmupSets: number;
  workingSets: number;
  reps: { min: number; max: number } | null;
  durationSec: number | null;
  pct1RM: number | null;
  rpe: number | null;
  rir: number | null;
  restSec: number;
}

/** Map session duration to how many exercises to include per day (45 -> 4, 60 -> 6, 90 -> 8). */
export function slotCountForDuration(minutes: WizardDuration, maxSlots: number): number {
  const target = minutes === 45 ? 4 : minutes === 60 ? 6 : 8;
  return Math.min(target, maxSlots);
}

/** Beginners always use RPE/RIR; only intermediate/advanced strength lifts may opt into %1RM. */
export function canUsePct1RM(goal: WizardGoal, experience: WizardExperience): boolean {
  return goal === 'strength' && experience !== 'beginner';
}

export function prescribeSlot(args: {
  goal: WizardGoal;
  experience: WizardExperience;
  role: SlotRole;
  isFirstCompound: boolean;
  usePct1RM?: boolean;
  isTimeExercise?: boolean;
}): SlotPrescription {
  const {
    goal,
    experience,
    role,
    isFirstCompound,
    usePct1RM = false,
    isTimeExercise = false,
  } = args;
  const warmupSets = isFirstCompound ? (goal === 'strength' ? 2 : 1) : 0;

  if (isTimeExercise) {
    return {
      warmupSets,
      workingSets: 3,
      reps: null,
      durationSec: experience === 'beginner' ? 45 : 60,
      pct1RM: null,
      rpe: null,
      rir: goal === 'general' ? 3 : 2,
      restSec: 60,
    };
  }

  if (goal === 'hypertrophy') {
    if (role === 'isolation') {
      return {
        warmupSets,
        workingSets: 3,
        reps: { min: 10, max: 15 },
        durationSec: null,
        pct1RM: null,
        rpe: null,
        rir: 2,
        restSec: 60,
      };
    }
    return {
      warmupSets,
      workingSets: experience === 'beginner' ? 3 : 4,
      reps: { min: 6, max: 10 },
      durationSec: null,
      pct1RM: null,
      rpe: null,
      rir: 2,
      restSec: role === 'primary' ? 120 : 90,
    };
  }

  if (goal === 'strength') {
    if (isFirstCompound) {
      return {
        warmupSets,
        workingSets: 5,
        reps: { min: 3, max: 5 },
        durationSec: null,
        pct1RM: usePct1RM && canUsePct1RM(goal, experience) ? 80 : null,
        rpe: 8,
        rir: null,
        restSec: 180,
      };
    }
    return {
      warmupSets,
      workingSets: 3,
      reps: { min: 6, max: 10 },
      durationSec: null,
      pct1RM: null,
      rpe: null,
      rir: 2,
      restSec: role === 'isolation' ? 75 : 120,
    };
  }

  return {
    warmupSets,
    workingSets: 3,
    reps: { min: 8, max: 12 },
    durationSec: null,
    pct1RM: null,
    rpe: null,
    rir: 3,
    restSec: role === 'isolation' ? 60 : 90,
  };
}

/** Expand a slot prescription into concrete PlannedSet entries (warmup first, then working). */
export function materializeSets(prescription: SlotPrescription, id: IdGen = uuidv7): PlannedSet[] {
  const sets: PlannedSet[] = [];
  for (let i = 0; i < prescription.warmupSets; i++) {
    sets.push({
      id: id(),
      index: sets.length + 1,
      type: 'warmup',
      target: {
        reps: prescription.reps ? { ...prescription.reps } : null,
        load: null,
        pct1RM: null,
        rpe: null,
        rir: null,
        restSec: 60,
        ...(prescription.durationSec !== null ? { durationSec: prescription.durationSec } : {}),
        note: '',
      },
    });
  }
  for (let i = 0; i < prescription.workingSets; i++) {
    sets.push({
      id: id(),
      index: sets.length + 1,
      type: 'working',
      target: {
        reps: prescription.reps ? { ...prescription.reps } : null,
        load: null,
        pct1RM: prescription.pct1RM,
        rpe: prescription.rpe,
        rir: prescription.rir,
        restSec: prescription.restSec,
        ...(prescription.durationSec !== null ? { durationSec: prescription.durationSec } : {}),
        note: '',
      },
    });
  }
  return sets;
}
