// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import builtinProfilesJson from '../../data/equipment-profiles.json';
import { EquipmentProfile } from './schema/equipment';
import type { Trainee } from './schema/trainee';
import type { Weight } from './units';

export const BUILTIN_EQUIPMENT_PROFILES: readonly EquipmentProfile[] =
  EquipmentProfile.array().parse(builtinProfilesJson);

const round6 = (n: number) => Math.round(n * 1e6) / 1e6;

/** Every weight this equipment can actually produce, ascending, in the profile's unit. */
export function availableWeights(profile: EquipmentProfile): number[] {
  const values = new Set<number>();
  if (profile.mode === 'step') {
    const n = Math.floor((profile.max - profile.min) / profile.step + 1e-9);
    for (let i = 0; i <= n; i++) values.add(round6(profile.min + i * profile.step));
  } else if (profile.mode === 'list') {
    for (const v of profile.list) values.add(round6(v));
  } else {
    let perSide = new Set<number>([0]);
    for (const plate of profile.plates) {
      const next = new Set(perSide);
      for (const base of perSide) {
        for (let k = 1; k <= plate.pairs; k++) next.add(round6(base + k * plate.weight));
      }
      perSide = next;
    }
    for (const side of perSide) values.add(round6(profile.bar + 2 * side));
  }
  return [...values].sort((a, b) => a - b);
}

export type Rounding = 'floor' | 'nearest';

export interface SnappedLoad extends Weight {
  /** True when the target was outside what the equipment can produce. */
  clamped: boolean;
}

/** Closest producible weight: "not above" (floor) or "nearest" (ties go lower) (§7.4). */
export function snapLoad(
  target: number,
  profile: EquipmentProfile,
  rounding: Rounding,
): SnappedLoad {
  const weights = availableWeights(profile);
  const min = weights[0] as number;
  const max = weights[weights.length - 1] as number;
  const clamped = target < min || target > max;
  let value = min;
  for (const w of weights) {
    if (rounding === 'floor') {
      if (w <= target + 1e-9) value = w;
    } else if (Math.abs(w - target) < Math.abs(value - target) - 1e-9) {
      value = w;
    }
  }
  return { value, unit: profile.unit, clamped };
}

/**
 * Which equipment profile applies; later sources win (§7.4):
 * exercise default → trainee override → program slot → chosen at runtime.
 */
export function resolveProfileId(sources: {
  exerciseDefault?: string | null;
  traineeOverride?: string | null;
  slotOverride?: string | null;
  runtime?: string | null;
}): string | null {
  return (
    sources.runtime ??
    sources.slotOverride ??
    sources.traineeOverride ??
    sources.exerciseDefault ??
    null
  );
}

export function traineeOverrideFor(trainee: Trainee, exerciseId: string): string | null {
  return (
    trainee.equipmentOverrides.find((o) => o.exerciseId === exerciseId)?.equipmentProfileId ?? null
  );
}
