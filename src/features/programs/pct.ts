// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { currentE1rm } from '../../domain/e1rm';
import { resolveProfileId, traineeOverrideFor } from '../../domain/equipment';
import { pctToLoad } from '../../domain/pct';
import type { EquipmentProfile } from '../../domain/schema/equipment';
import type { LoadType } from '../../domain/schema/exercise';
import type { Session } from '../../domain/schema/session';
import type { Settings } from '../../domain/schema/settings';
import type { Trainee } from '../../domain/schema/trainee';
import { fromKg } from '../../domain/units';
import type { PctPreview } from './SetRow';

export interface PctContext {
  trainee: Trainee | null;
  sessions: readonly Session[];
  settings: Settings;
  profiles: readonly EquipmentProfile[];
  today: string;
}

/**
 * The weight a %1RM target means for this trainee today (§5.3 PG-7): their
 * current 1RM, snapped to the slot's equipment profile in that profile's unit.
 * Templates have no trainee, so no preview.
 */
export function pctPreviewFor(
  ctx: PctContext,
  slot: { exerciseId: string; equipmentProfileId: string | null },
  exercise: { loadType: LoadType; defaultEquipmentProfileId: string | null } | undefined,
  pct: number,
): PctPreview {
  const { trainee } = ctx;
  if (!trainee || !exercise) return { text: null, clamped: false };
  const oneRm = currentE1rm({
    trainee,
    exerciseId: slot.exerciseId,
    loadType: exercise.loadType,
    sessions: ctx.sessions,
    asOf: ctx.today,
    options: { formula: ctx.settings.e1rmFormula, useRpe: ctx.settings.e1rmUseRpe },
  });
  if (!oneRm) return { text: null, clamped: false };
  const profileId = resolveProfileId({
    exerciseDefault: exercise.defaultEquipmentProfileId,
    traineeOverride: traineeOverrideFor(trainee, slot.exerciseId),
    slotOverride: slot.equipmentProfileId,
  });
  const profile = ctx.profiles.find((p) => p.id === profileId);
  if (profile) {
    const snapped = pctToLoad(oneRm.kg, pct, profile, ctx.settings.pctRounding)!;
    return { text: `${snapped.value} ${snapped.unit}`, clamped: snapped.clamped };
  }
  const unit = ctx.settings.displayUnit;
  const value = Math.round(fromKg((oneRm.kg * pct) / 100, unit) * 10) / 10;
  return { text: `${value} ${unit}`, clamped: false };
}
