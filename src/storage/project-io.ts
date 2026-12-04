// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { mergeProjects, purgeTombstones, type MergeSummary } from '../domain/merge';
import { parseProjectFile, type ParseIssue } from '../domain/migrations';
import { BUILTIN_PREFIX, CUSTOM_PREFIX } from '../domain/schema/common';
import { CURRENT_SCHEMA_VERSION, ProjectFile, SCHEMA_URL } from '../domain/schema/project';
import { getBackupState, markChanged } from './backup-state';
import { decrypt, EncryptedEnvelope, looksEncrypted, WrongPasswordError } from './crypto';
import { ENTITY_TABLES, type EntityTableName } from './db';
import type { Repository } from './repository';

export const FILE_EXTENSION = '.coachchch';

export interface ExportOptions {
  appVersion: string;
}

async function snapshot(repo: Repository, options: ExportOptions): Promise<ProjectFile> {
  const { db } = repo;
  const settings = await repo.getSettings();
  const state = await getBackupState(db);
  return {
    $schema: SCHEMA_URL,
    format: 'coachchch',
    schemaVersion: CURRENT_SCHEMA_VERSION,
    appVersion: options.appVersion,
    scope: 'project',
    exportedAt: new Date().toISOString(),
    exportedBy: { mode: settings.mode ?? 'coach', name: settings.ownerName ?? '' },
    settings,
    equipmentProfiles: await db.equipmentProfiles.toArray(),
    customExercises: await db.customExercises.toArray(),
    trainees: await db.trainees.toArray(),
    programs: await db.programs.toArray(),
    sessions: await db.sessions.toArray(),
    meta: { lastExportAt: state.lastExportAt },
  };
}

/**
 * The whole project as a validated file object. Tombstones older than the
 * retention period are dropped. Call markExported() only after saving succeeds.
 */
export async function exportProject(
  repo: Repository,
  options: ExportOptions,
  now: Date = new Date(),
): Promise<ProjectFile> {
  const project = await snapshot(repo, options);
  const stamped = {
    ...project,
    exportedAt: now.toISOString(),
    meta: { lastExportAt: now.toISOString() },
  };
  return ProjectFile.parse(purgeTombstones(stamped, now));
}

/**
 * A trainee exchange file (§8.4): the trainee, their programs and sessions, and
 * the custom exercises and user equipment profiles those reference.
 */
export async function exportTrainee(
  repo: Repository,
  traineeId: string,
  options: ExportOptions,
  now: Date = new Date(),
): Promise<ProjectFile> {
  const full = await exportProject(repo, options, now);
  const trainee = full.trainees.find((t) => t.id === traineeId && !t.deletedAt);
  if (!trainee) throw new Error(`Trainee ${traineeId} not found`);
  const programs = full.programs.filter((p) => p.traineeId === traineeId);
  const sessions = full.sessions.filter((s) => s.traineeId === traineeId);

  const exerciseIds = new Set<string>();
  const profileIds = new Set<string>();
  for (const m of trainee.manual1RM) exerciseIds.add(m.exerciseId);
  for (const o of trainee.equipmentOverrides) {
    exerciseIds.add(o.exerciseId);
    profileIds.add(o.equipmentProfileId);
  }
  for (const slot of programs.flatMap((p) =>
    p.weeks.flatMap((w) => w.days.flatMap((d) => d.slots)),
  )) {
    exerciseIds.add(slot.exerciseId);
    if (slot.equipmentProfileId) profileIds.add(slot.equipmentProfileId);
  }
  for (const entry of sessions.flatMap((s) => s.entries)) {
    exerciseIds.add(entry.exerciseId);
    if (entry.substitutedFrom) exerciseIds.add(entry.substitutedFrom);
    if (entry.equipmentProfileId) profileIds.add(entry.equipmentProfileId);
  }
  const customExercises = full.customExercises.filter(
    (e) => e.id.startsWith(CUSTOM_PREFIX) && exerciseIds.has(e.id),
  );
  for (const e of customExercises) {
    if (e.defaultEquipmentProfileId) profileIds.add(e.defaultEquipmentProfileId);
  }
  const equipmentProfiles = full.equipmentProfiles.filter(
    (p) => !p.id.startsWith(BUILTIN_PREFIX) && profileIds.has(p.id),
  );

  return ProjectFile.parse({
    ...full,
    scope: 'trainee',
    trainees: [trainee],
    programs,
    sessions,
    customExercises,
    equipmentProfiles,
  });
}

/** UTF-8 JSON with 2-space indentation (§6.2). */
export function serialize(value: ProjectFile | EncryptedEnvelope): string {
  return JSON.stringify(value, null, 2) + '\n';
}

/** Characters not allowed in file names on Windows/macOS, plus control characters. */
// eslint-disable-next-line no-control-regex -- stripping control characters is the point
const UNSAFE_FILENAME_CHARS = /[\\/:*?"<>|\u0000-\u001f]+/g;

function safeSegment(text: string): string {
  return text.normalize('NFC').replace(UNSAFE_FILENAME_CHARS, '').trim().replace(/\s+/g, '-');
}

/** `coachchch_<owner or trainee>_<YYYY-MM-DD>.coachchch` (§6.2). */
export function fileName(project: ProjectFile): string {
  const who =
    project.scope === 'trainee' ? (project.trainees[0]?.nickname ?? '') : project.exportedBy.name;
  const date = project.exportedAt.slice(0, 10);
  const parts = ['coachchch', safeSegment(who), date].filter(Boolean);
  return parts.join('_') + FILE_EXTENSION;
}

export type ReadError =
  | 'invalid_json'
  | 'password_required'
  | 'wrong_password'
  | 'unknown_format'
  | 'newer_version'
  | 'invalid';

export type ReadResult =
  | { ok: true; project: ProjectFile; encrypted: boolean }
  | { ok: false; error: ReadError; issues: ParseIssue[] };

const fail = (error: ReadError, issues: ParseIssue[] = []): ReadResult => ({
  ok: false,
  error,
  issues,
});

/** Parse an imported file: decrypt if needed, migrate, validate. Never touches the database. */
export async function readProjectFile(text: string, password?: string): Promise<ReadResult> {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    return fail('invalid_json');
  }
  let encrypted = false;
  if (looksEncrypted(json)) {
    const envelope = EncryptedEnvelope.safeParse(json);
    if (!envelope.success) return fail('unknown_format');
    if (!password) return fail('password_required');
    try {
      json = JSON.parse(await decrypt(envelope.data, password));
    } catch (err) {
      return fail(err instanceof WrongPasswordError ? 'wrong_password' : 'invalid_json');
    }
    encrypted = true;
  }
  const parsed = parseProjectFile(json);
  if (parsed.ok) return { ok: true, project: parsed.data, encrypted };
  return fail(parsed.reason, parsed.issues);
}

/**
 * Replace all local data with a project file (§6.5). `backup` must save the
 * current data first; if it throws, nothing is changed.
 */
export async function replaceAll(
  repo: Repository,
  project: ProjectFile,
  options: { backup: () => Promise<void> },
): Promise<void> {
  if (project.scope !== 'project') throw new Error('Only full project files can replace data');
  await options.backup();
  const { db } = repo;
  await db.transaction('rw', [...ENTITY_TABLES.map((n) => db.table(n)), db.kv], async () => {
    for (const name of ENTITY_TABLES) {
      const table = db.entityTable(name);
      await table.clear();
      await table.bulkPut(project[name] as never[]);
    }
    await db.kv.put({ key: 'settings', value: project.settings });
    // The imported file is itself a backup of exactly this data.
    const prev = (await db.kv.get('backup'))?.value as { firstPromptShown?: boolean } | undefined;
    await db.kv.put({
      key: 'backup',
      value: {
        lastExportAt: project.exportedAt,
        changedIds: [],
        dirtySince: null,
        snoozedUntil: null,
        firstPromptShown: prev?.firstPromptShown ?? false,
      },
    });
  });
}

/**
 * Merge a project or trainee file into local data (§6.5): union by id, newer
 * updatedAt wins, local settings kept. Returns the added/updated/conflict counts.
 */
export async function mergeInto(
  repo: Repository,
  incoming: ProjectFile,
  now: Date = new Date(),
): Promise<MergeSummary> {
  const { db } = repo;
  return db.transaction('rw', [...ENTITY_TABLES.map((n) => db.table(n)), db.kv], async () => {
    const local = await snapshot(repo, { appVersion: incoming.appVersion });
    const { result, summary } = mergeProjects(local, incoming);
    const changed: string[] = [];
    for (const name of ENTITY_TABLES) {
      const before = new Map(
        (local[name] as { id: string }[]).map((e) => [e.id, JSON.stringify(e)]),
      );
      const writes = (result[name] as { id: string }[]).filter(
        (e) => before.get(e.id) !== JSON.stringify(e),
      );
      await db.entityTable(name as EntityTableName).bulkPut(writes as never[]);
      changed.push(...writes.map((e) => `${name}:${e.id}`));
    }
    await markChanged(db, changed, now);
    return summary;
  });
}
