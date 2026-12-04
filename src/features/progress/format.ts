// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { fromKg, type WeightUnit } from '../../domain/units';

/** A kg value shown in the display unit, rounded to 0.1 (§7.2 rule 6). */
export function inUnit(kg: number, unit: WeightUnit): number {
  return Math.round(fromKg(kg, unit) * 10) / 10;
}

export const showWeight = (kg: number, unit: WeightUnit) => `${inUnit(kg, unit)} ${unit}`;
