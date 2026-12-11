// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { z } from 'zod';
import { daysBetween } from '../domain/dates';
import { mergeUnmatchedRecords, type UnmatchedImportRecord } from '../domain/exercise-report';
import { TOMBSTONE_RETENTION_DAYS } from '../domain/merge';
import {
  planMergeCustomExercise,
  type MergeCustomExercisePreview,
} from '../domain/merge-custom-exercise';
import { EquipmentProfile } from '../domain/schema/equipment';
import { Exercise } from '../domain/schema/exercise';
import { ImportAlias, type ImportSource } from '../domain/schema/import-alias';
import { Program } from '../domain/schema/program';
import { Session } from '../domain/schema/session';
import { DEFAULT_SETTINGS, Settings } from '../domain/schema/settings';
import { Trainee } from '../domain/schema/trainee';
import { markChanged } from './backup-state';
import { systemClock, type Clock } from './clock';
import { ENTITY_TABLES, type CoachchchDB, type EntityMap, type EntityTableName } from './db';

const SCHEMAS: { [K in EntityTableName]: z.ZodType<EntityMap[K]> } = {
  trainees: Trainee,
  programs: Program,
  sessions: Session,
  equipmentProfiles: EquipmentProfile,
  customExercises: Exercise,
  importAliases: ImportAlias,
};

const SETTINGS_KEY = 'settings';
export const UNMATCHED_IMPORT_NAMES_KEY = 'unmatchedImportNames';
export const CUSTOM_EXERCISE_ORIGINS_KEY = 'customExerciseOrigins';
export const AUTO_PROGRESSION_KEY = 'autoProgression';

/** What callers pass to save(): timestamps are filled in by the repository. */
export type Draft<T> = Omit<T, 'createdAt' | 'updatedAt'> & {
  createdAt?: string;
  updatedAt?: string;
};

/** Payload written atomically when importing a workout from external text. */
export interface ImportSavePayload {
  readonly newCustomExercises: readonly Draft<Exercise>[];
  readonly session: Draft<Session>;
  readonly aliasesToSave: readonly Draft<ImportAlias>[];
  readonly unmatchedToRecord?: readonly Omit<UnmatchedImportRecord, 'recordedAt'>[];
  readonly customOrigin?: ImportSource;
}

function parseUnmatchedList(raw: unknown): UnmatchedImportRecord[] {
  if (!Array.isArray(raw)) return [];
  const out: UnmatchedImportRecord[] = [];
  for (const item of raw) {
    if (
      item &&
      typeof item === 'object' &&
      ((item as { source?: unknown }).source === 'hevy' ||
        (item as { source?: unknown }).source === 'gymwork') &&
      typeof (item as { name?: unknown }).name === 'string' &&
      ((item as { outcome?: unknown }).outcome === 'custom' ||
        (item as { outcome?: unknown }).outcome === 'skipped') &&
      typeof (item as { recordedAt?: unknown }).recordedAt === 'string'
    ) {
      out.push(item as UnmatchedImportRecord);
    }
  }
  return out;
}

function parseOriginMap(raw: unknown): Record<string, ImportSource> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return {};
  const out: Record<string, ImportSource> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (v === 'hevy' || v === 'gymwork') {
      out[k] = v;
    }
  }
  return out;
}

export class Repository {
  constructor(
    readonly db: CoachchchDB,
    private readonly clock: Clock = systemClock,
  ) {}

  private async putInTx<K extends EntityTableName>(
    name: K,
    draft: Draft<EntityMap[K]>,
    iso: string,
  ): Promise<EntityMap[K]> {
    const table = this.db.entityTable(name);
    const existing = await table.get(draft.id);
    const record = SCHEMAS[name].parse({
      ...draft,
      createdAt: existing?.createdAt ?? draft.createdAt ?? iso,
      updatedAt: iso,
    });
    await table.put(record);
    return record;
  }

  /** Validate, stamp createdAt/updatedAt and write; marks the entity as changed since export. */
  async save<K extends EntityTableName>(
    name: K,
    draft: Draft<EntityMap[K]>,
  ): Promise<EntityMap[K]> {
    const now = this.clock.now();
    const table = this.db.entityTable(name);
    return this.db.transaction('rw', table, this.db.kv, async () => {
      const record = await this.putInTx(name, draft, now.toISOString());
      await markChanged(this.db, [`${name}:${draft.id}`], now);
      return record;
    });
  }

  /** Atomically write imported custom exercises, session, aliases, and device-local report hints inside a single transaction. */
  async saveImport(payload: ImportSavePayload): Promise<Session> {
    const now = this.clock.now();
    const iso = now.toISOString();
    return this.db.transaction(
      'rw',
      [this.db.customExercises, this.db.sessions, this.db.importAliases, this.db.kv],
      async () => {
        const changedIds: string[] = [];
        for (const ex of payload.newCustomExercises) {
          await this.putInTx('customExercises', ex, iso);
          changedIds.push(`customExercises:${ex.id}`);
        }
        const savedSession = await this.putInTx('sessions', payload.session, iso);
        changedIds.push(`sessions:${savedSession.id}`);
        for (const alias of payload.aliasesToSave) {
          await this.putInTx('importAliases', alias, iso);
          changedIds.push(`importAliases:${alias.id}`);
        }
        if (payload.customOrigin && payload.newCustomExercises.length > 0) {
          const prevOrigins = parseOriginMap(
            (await this.db.kv.get(CUSTOM_EXERCISE_ORIGINS_KEY))?.value,
          );
          for (const ex of payload.newCustomExercises) {
            prevOrigins[ex.id] = payload.customOrigin;
          }
          await this.db.kv.put({ key: CUSTOM_EXERCISE_ORIGINS_KEY, value: prevOrigins });
        }
        if (payload.unmatchedToRecord && payload.unmatchedToRecord.length > 0) {
          const prevUnmatched = parseUnmatchedList(
            (await this.db.kv.get(UNMATCHED_IMPORT_NAMES_KEY))?.value,
          );
          const incoming: UnmatchedImportRecord[] = payload.unmatchedToRecord.map((u) => ({
            ...u,
            recordedAt: iso,
          }));
          const merged = mergeUnmatchedRecords(prevUnmatched, incoming);
          await this.db.kv.put({ key: UNMATCHED_IMPORT_NAMES_KEY, value: merged });
        }
        await markChanged(this.db, changedIds, now);
        return savedSession;
      },
    );
  }

  /**
   * Atomically merge a custom exercise into a built-in library exercise in one transaction:
   * rewrites references in sessions, programs, importAliases, and trainees, cleans up
   * customExerciseOrigins in kv, and tombstones the custom exercise (never hard-deletes).
   */
  async mergeCustomExercise(
    customExerciseId: string,
    targetExerciseId: string,
  ): Promise<MergeCustomExercisePreview> {
    const now = this.clock.now();
    const iso = now.toISOString();
    return this.db.transaction(
      'rw',
      [
        this.db.customExercises,
        this.db.sessions,
        this.db.programs,
        this.db.importAliases,
        this.db.trainees,
        this.db.kv,
      ],
      async () => {
        const [customExercises, sessions, programs, importAliases, trainees, originsRow] =
          await Promise.all([
            this.db.customExercises.toArray(),
            this.db.sessions.toArray(),
            this.db.programs.toArray(),
            this.db.importAliases.toArray(),
            this.db.trainees.toArray(),
            this.db.kv.get(CUSTOM_EXERCISE_ORIGINS_KEY),
          ]);

        const plan = planMergeCustomExercise({
          customExerciseId,
          targetExerciseId,
          customExercises,
          sessions,
          programs,
          importAliases,
          trainees,
          customExerciseOrigins: parseOriginMap(originsRow?.value),
        });

        const changedIds: string[] = [];
        for (const s of plan.sessionsToUpdate) {
          await this.putInTx('sessions', s, iso);
          changedIds.push(`sessions:${s.id}`);
        }
        for (const p of plan.programsToUpdate) {
          await this.putInTx('programs', p, iso);
          changedIds.push(`programs:${p.id}`);
        }
        for (const a of plan.importAliasesToUpdate) {
          await this.putInTx('importAliases', a, iso);
          changedIds.push(`importAliases:${a.id}`);
        }
        for (const t of plan.traineesToUpdate) {
          await this.putInTx('trainees', t, iso);
          changedIds.push(`trainees:${t.id}`);
        }

        const tombstoned = Exercise.parse({
          ...plan.customExerciseToTombstone,
          deletedAt: iso,
          updatedAt: iso,
        });
        await this.db.customExercises.put(tombstoned);
        changedIds.push(`customExercises:${tombstoned.id}`);

        if (plan.nextCustomExerciseOrigins !== null) {
          await this.db.kv.put({
            key: CUSTOM_EXERCISE_ORIGINS_KEY,
            value: plan.nextCustomExerciseOrigins,
          });
        }

        await markChanged(this.db, changedIds, now);
        return plan.preview;
      },
    );
  }

  /** Live (not deleted) entity by id. */
  async get<K extends EntityTableName>(name: K, id: string): Promise<EntityMap[K] | undefined> {
    const item = await this.db.entityTable(name).get(id);
    return item && !item.deletedAt ? item : undefined;
  }

  /** All live entities of a table. */
  async list<K extends EntityTableName>(name: K): Promise<EntityMap[K][]> {
    return (await this.db.entityTable(name).toArray()).filter((e) => !e.deletedAt);
  }

  async sessionsOf(traineeId: string): Promise<Session[]> {
    const sessions = await this.db.sessions.where('traineeId').equals(traineeId).sortBy('date');
    return sessions.filter((s) => !s.deletedAt);
  }

  /** Soft delete: keep a tombstone so older files cannot bring it back (§6.5). */
  async remove(name: EntityTableName, id: string): Promise<boolean> {
    const now = this.clock.now();
    const table = this.db.entityTable(name);
    return this.db.transaction('rw', table, this.db.kv, async () => {
      const existing = await table.get(id);
      if (!existing || existing.deletedAt) return false;
      const iso = now.toISOString();
      await table.put({ ...existing, deletedAt: iso, updatedAt: iso });
      await markChanged(this.db, [`${name}:${id}`], now);
      return true;
    });
  }

  /** Physically drop tombstones past the retention period; run at startup. */
  async purgeExpiredTombstones(retentionDays: number = TOMBSTONE_RETENTION_DAYS): Promise<number> {
    const now = this.clock.now();
    let removed = 0;
    await this.db.transaction(
      'rw',
      ENTITY_TABLES.map((n) => this.db.table(n)),
      async () => {
        for (const name of ENTITY_TABLES) {
          const table = this.db.entityTable(name);
          const expired = (await table.toArray()).filter(
            (e) => e.deletedAt && daysBetween(e.deletedAt, now) > retentionDays,
          );
          await table.bulkDelete(expired.map((e) => e.id));
          removed += expired.length;
        }
      },
    );
    return removed;
  }

  async getSettings(): Promise<Settings> {
    const row = await this.db.kv.get(SETTINGS_KEY);
    const parsed = Settings.safeParse(row?.value);
    return parsed.success ? parsed.data : DEFAULT_SETTINGS;
  }

  async saveSettings(settings: Settings): Promise<Settings> {
    const value = Settings.parse(settings);
    await this.db.transaction('rw', this.db.kv, async () => {
      await this.db.kv.put({ key: SETTINGS_KEY, value });
      await markChanged(this.db, [SETTINGS_KEY], this.clock.now());
    });
    return value;
  }

  /** Atomically merge a partial patch into stored settings inside one transaction. */
  async updateSettings(patch: Partial<Settings>): Promise<Settings> {
    return this.db.transaction('rw', this.db.kv, async () => {
      const current = await this.getSettings();
      const value = Settings.parse({ ...current, ...patch });
      await this.db.kv.put({ key: SETTINGS_KEY, value });
      await markChanged(this.db, [SETTINGS_KEY], this.clock.now());
      return value;
    });
  }

  /** Device-local preferred "self" trainee ID for solo mode (M13; kept in kv without bumping schemaVersion). */
  async getSoloTraineeId(): Promise<string | null> {
    const row = await this.db.kv.get('soloTraineeId');
    return typeof row?.value === 'string' && row.value.length > 0 ? row.value : null;
  }

  /** Persist or clear the device-local preferred "self" trainee ID. */
  async setSoloTraineeId(id: string | null): Promise<void> {
    if (id) {
      await this.db.kv.put({ key: 'soloTraineeId', value: id });
    } else {
      await this.db.kv.delete('soloTraineeId');
    }
  }

  /** Device-local list of recent unmatched external exercise names (capped at 200; not in project files). */
  async getUnmatchedImportNames(): Promise<UnmatchedImportRecord[]> {
    const row = await this.db.kv.get(UNMATCHED_IMPORT_NAMES_KEY);
    return parseUnmatchedList(row?.value);
  }

  /** Device-local map of custom exercise IDs created via text import to their source app (not in project files). */
  async getCustomExerciseOrigins(): Promise<Record<string, ImportSource>> {
    const row = await this.db.kv.get(CUSTOM_EXERCISE_ORIGINS_KEY);
    return parseOriginMap(row?.value);
  }

  /** Device-local toggle for M14 double-progression suggestions (defaults to true; not in project files). */
  async getAutoProgression(): Promise<boolean> {
    const row = await this.db.kv.get(AUTO_PROGRESSION_KEY);
    return row?.value === false ? false : true;
  }

  /** Persist the device-local toggle for M14 double-progression suggestions. */
  async setAutoProgression(enabled: boolean): Promise<void> {
    await this.db.kv.put({ key: AUTO_PROGRESSION_KEY, value: enabled });
  }
}
