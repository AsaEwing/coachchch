// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import type { z } from 'zod';
import { TOMBSTONE_RETENTION_DAYS } from '../domain/merge';
import { EquipmentProfile } from '../domain/schema/equipment';
import { Exercise } from '../domain/schema/exercise';
import { ImportAlias } from '../domain/schema/import-alias';
import { Program } from '../domain/schema/program';
import { Session } from '../domain/schema/session';
import { DEFAULT_SETTINGS, Settings } from '../domain/schema/settings';
import { Trainee } from '../domain/schema/trainee';
import { daysBetween } from '../domain/dates';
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

  /** Atomically write imported custom exercises, session, and aliases inside a single transaction. */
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
        await markChanged(this.db, changedIds, now);
        return savedSession;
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
}
