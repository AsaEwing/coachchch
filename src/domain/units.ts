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

export type DistanceUnit = 'm' | 'km' | 'mi';

/** A distance exactly as the user entered it. Never rewrite the stored value. */
export interface Distance {
  value: number;
  unit: DistanceUnit;
}

export const MI_TO_M = 1609.344;

export function toMeters(distance: Distance): number {
  if (distance.unit === 'm') return distance.value;
  return distance.value * (distance.unit === 'km' ? 1000 : MI_TO_M);
}

/** Seconds per km or per mile; null when there is no distance. Computed, never stored. */
export function paceSecPer(
  durationSec: number,
  distance: Distance,
  per: 'km' | 'mi',
): number | null {
  const meters = toMeters(distance);
  if (meters <= 0) return null;
  return (durationSec / meters) * (per === 'km' ? 1000 : MI_TO_M);
}
