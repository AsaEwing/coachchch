// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
export type WeightUnit = 'kg' | 'lb';

/** A weight exactly as the user entered it. Never rewrite the stored value. */
export interface Weight {
  value: number;
  unit: WeightUnit;
}

export const LB_TO_KG = 0.45359237;

export function toKg(weight: Weight): number {
  return weight.unit === 'kg' ? weight.value : weight.value * LB_TO_KG;
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kg / LB_TO_KG;
}

/** Convert for display/calculation only; the result is a new in-memory value. */
export function convert(weight: Weight, unit: WeightUnit): Weight {
  return { value: fromKg(toKg(weight), unit), unit };
}
