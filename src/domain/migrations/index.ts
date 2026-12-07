// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { z } from 'zod';
import { CURRENT_SCHEMA_VERSION, ProjectFile, SCHEMA_URL } from '../schema/project';

export class UnknownFormatError extends Error {
  constructor() {
    super('Not a coachchch project file');
    this.name = 'UnknownFormatError';
  }
}

/** The file was written by a newer app version; the user should reload to update. */
export class NewerVersionError extends Error {
  constructor(public readonly version: number) {
    super(`Schema version ${version} is newer than supported version ${CURRENT_SCHEMA_VERSION}`);
    this.name = 'NewerVersionError';
  }
}

type Json = Record<string, unknown>;
/** Upgrades data from version `n` (the key) to `n + 1`. */
export type Migration = (data: Json) => Json;

export const MIGRATIONS: Readonly<Record<number, Migration>> = {
  // v1 -> v2: optional session/entry restSecOverride and performance rir fields (§13).
  1: (data) => ({
    ...data,
    ...(typeof data.$schema === 'string' && data.$schema.includes('coachchch.v1.schema.json')
      ? { $schema: data.$schema.replace('coachchch.v1.schema.json', 'coachchch.v2.schema.json') }
      : {}),
  }),
  // v2 -> v3: optional weeklyMuscleTargets on settings and trainees (M12, §13).
  2: (data) => ({
    ...data,
    ...(typeof data.$schema === 'string' && data.$schema.includes('coachchch.v2.schema.json')
      ? { $schema: data.$schema.replace('coachchch.v2.schema.json', 'coachchch.v3.schema.json') }
      : {}),
  }),
  // v3 -> v4: project-wide importAliases table + optional session title/durationMin.
  3: (data) => ({
    ...data,
    importAliases: Array.isArray(data.importAliases) ? data.importAliases : [],
    ...(typeof data.$schema === 'string' && data.$schema.includes('coachchch.v3.schema.json')
      ? { $schema: SCHEMA_URL }
      : {}),
  }),
};

const isObject = (v: unknown): v is Json =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

export function migrate(
  raw: unknown,
  registry: Readonly<Record<number, Migration>> = MIGRATIONS,
  target: number = CURRENT_SCHEMA_VERSION,
): Json {
  if (!isObject(raw) || raw.format !== 'coachchch') throw new UnknownFormatError();
  let version = raw.schemaVersion;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) {
    throw new UnknownFormatError();
  }
  if (version > target) throw new NewerVersionError(version);
  let data = raw;
  while (version < target) {
    const step = registry[version];
    if (!step) throw new Error(`Missing migration from schema version ${version}`);
    version += 1;
    data = { ...step(data), schemaVersion: version };
  }
  return data;
}

export interface ParseIssue {
  path: string;
  message: string;
}

export type ParseResult =
  | { ok: true; data: ProjectFile }
  | { ok: false; reason: 'unknown_format' | 'newer_version' | 'invalid'; issues: ParseIssue[] };

/** Migrate then validate an imported file; never throws for bad input (§6.5). */
export function parseProjectFile(raw: unknown): ParseResult {
  let migrated: Json;
  try {
    migrated = migrate(raw);
  } catch (err) {
    if (err instanceof NewerVersionError) return { ok: false, reason: 'newer_version', issues: [] };
    return { ok: false, reason: 'unknown_format', issues: [] };
  }
  const parsed = ProjectFile.safeParse(migrated);
  if (parsed.success) return { ok: true, data: parsed.data };
  return { ok: false, reason: 'invalid', issues: toIssues(parsed.error) };
}

function toIssues(error: z.ZodError): ParseIssue[] {
  return error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message }));
}
