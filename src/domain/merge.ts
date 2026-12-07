// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { daysBetween } from './dates';
import type { ProjectFile } from './schema/project';

export const TOMBSTONE_RETENTION_DAYS = 90;

interface Entity {
  id: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface MergeSummary {
  added: number;
  updated: number;
  conflicts: number;
}

const COLLECTIONS = [
  'equipmentProfiles',
  'customExercises',
  'importAliases',
  'trainees',
  'programs',
  'sessions',
] as const;

/**
 * Union by id; when both sides have an id the newer `updatedAt` wins.
 * A conflict is an id changed on both sides where the local copy is kept.
 */
export function mergeCollection<T extends Entity>(
  local: readonly T[],
  incoming: readonly T[],
): { items: T[]; summary: MergeSummary } {
  const summary: MergeSummary = { added: 0, updated: 0, conflicts: 0 };
  const byId = new Map(local.map((item) => [item.id, item]));
  for (const theirs of incoming) {
    const ours = byId.get(theirs.id);
    if (!ours) {
      byId.set(theirs.id, theirs);
      if (!theirs.deletedAt) summary.added += 1;
      continue;
    }
    if (JSON.stringify(ours) === JSON.stringify(theirs)) continue;
    if (Date.parse(theirs.updatedAt) > Date.parse(ours.updatedAt)) {
      byId.set(theirs.id, theirs);
      summary.updated += 1;
    } else {
      summary.conflicts += 1;
    }
  }
  return { items: [...byId.values()], summary };
}

/** Merge an imported project or trainee file into the local data (§6.5). Settings stay local. */
export function mergeProjects(
  local: ProjectFile,
  incoming: ProjectFile,
): { result: ProjectFile; summary: MergeSummary } {
  const summary: MergeSummary = { added: 0, updated: 0, conflicts: 0 };
  const result: ProjectFile = { ...local };
  for (const key of COLLECTIONS) {
    const merged = mergeCollection<Entity>(local[key], incoming[key]);
    (result as Record<string, unknown>)[key] = merged.items;
    summary.added += merged.summary.added;
    summary.updated += merged.summary.updated;
    summary.conflicts += merged.summary.conflicts;
  }
  return { result, summary };
}

/** Drop tombstones older than the retention period. */
export function purgeTombstones(
  project: ProjectFile,
  now: Date,
  retentionDays: number = TOMBSTONE_RETENTION_DAYS,
): ProjectFile {
  const keep = (e: Entity) => !e.deletedAt || daysBetween(e.deletedAt, now) <= retentionDays;
  const result: ProjectFile = { ...project };
  for (const key of COLLECTIONS) {
    (result as Record<string, unknown>)[key] = (project[key] as Entity[]).filter(keep);
  }
  return result;
}
