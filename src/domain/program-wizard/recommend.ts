// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Rule-based split recommendation (§5.3 PG-11). Pure, offline, deterministic.
import type { SplitDayId, SplitId, WizardDays, WizardExperience } from './schema';

export interface SplitOption {
  id: SplitId;
  days: readonly SplitDayId[];
}

export interface SplitRecommendation {
  recommended: SplitOption;
  /** All applicable splits for the chosen daysPerWeek, with `recommended` listed first. */
  options: readonly SplitOption[];
}

const SPLITS: Record<SplitId, SplitOption> = {
  full_body_2: { id: 'full_body_2', days: ['full-body-A', 'full-body-B'] },
  upper_lower_2: { id: 'upper_lower_2', days: ['upper-A', 'lower-A'] },
  full_body_3: { id: 'full_body_3', days: ['full-body-A', 'full-body-B', 'full-body-C'] },
  ppl_3: { id: 'ppl_3', days: ['push', 'pull', 'legs'] },
  upper_lower_full_3: { id: 'upper_lower_full_3', days: ['upper-A', 'lower-A', 'full-body-A'] },
  upper_lower_4: { id: 'upper_lower_4', days: ['upper-A', 'lower-A', 'upper-B', 'lower-B'] },
  ppl_full_4: { id: 'ppl_full_4', days: ['push', 'pull', 'legs', 'full-body-A'] },
  upper_lower_ppl_5: {
    id: 'upper_lower_ppl_5',
    days: ['upper-A', 'lower-A', 'push', 'pull', 'legs'],
  },
  upper_lower_full_5: {
    id: 'upper_lower_full_5',
    days: ['upper-A', 'lower-A', 'upper-B', 'lower-B', 'full-body-A'],
  },
  ppl_6: { id: 'ppl_6', days: ['push', 'pull', 'legs', 'push', 'pull', 'legs'] },
  upper_lower_6: {
    id: 'upper_lower_6',
    days: ['upper-A', 'lower-A', 'upper-B', 'lower-B', 'upper-A', 'lower-A'],
  },
};

/** Recommend a primary split and list all applicable splits for the given schedule and experience. */
export function recommendSplits(
  daysPerWeek: WizardDays,
  experience: WizardExperience,
): SplitRecommendation {
  switch (daysPerWeek) {
    case 2:
      return {
        recommended: SPLITS.full_body_2,
        options: [SPLITS.full_body_2, SPLITS.upper_lower_2],
      };
    case 3:
      if (experience === 'beginner') {
        return {
          recommended: SPLITS.full_body_3,
          options: [SPLITS.full_body_3, SPLITS.upper_lower_full_3, SPLITS.ppl_3],
        };
      }
      return {
        recommended: SPLITS.ppl_3,
        options: [SPLITS.ppl_3, SPLITS.upper_lower_full_3, SPLITS.full_body_3],
      };
    case 4:
      return {
        recommended: SPLITS.upper_lower_4,
        options: [SPLITS.upper_lower_4, SPLITS.ppl_full_4],
      };
    case 5:
      return {
        recommended: SPLITS.upper_lower_ppl_5,
        options: [SPLITS.upper_lower_ppl_5, SPLITS.upper_lower_full_5],
      };
    case 6:
      return {
        recommended: SPLITS.ppl_6,
        options: [SPLITS.ppl_6, SPLITS.upper_lower_6],
      };
  }
}
