// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { snapLoad, type Rounding, type SnappedLoad } from './equipment';
import type { EquipmentProfile } from './schema/equipment';
import { fromKg } from './units';

/**
 * %1RM → a weight the equipment can produce (§7.2 rule 5), or null when there
 * is no 1RM yet (the UI shows "—").
 */
export function pctToLoad(
  oneRmKg: number | null,
  pct: number,
  profile: EquipmentProfile,
  rounding: Rounding,
): SnappedLoad | null {
  if (oneRmKg === null) return null;
  return snapLoad(fromKg((oneRmKg * pct) / 100, profile.unit), profile, rounding);
}
