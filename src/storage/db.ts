// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import Dexie, { type Table } from 'dexie';
import type { EquipmentProfile } from '../domain/schema/equipment';
import type { Exercise } from '../domain/schema/exercise';
import type { ImportAlias } from '../domain/schema/import-alias';
import type { Program } from '../domain/schema/program';
import type { Session } from '../domain/schema/session';
import type { Trainee } from '../domain/schema/trainee';

export interface KvRow {
  key: string;
  value: unknown;
}

export interface EntityMap {
  trainees: Trainee;
  programs: Program;
  sessions: Session;
  equipmentProfiles: EquipmentProfile;
  customExercises: Exercise;
  importAliases: ImportAlias;
}
export type EntityTableName = keyof EntityMap;

export const ENTITY_TABLES: readonly EntityTableName[] = [
  'trainees',
  'programs',
  'sessions',
  'equipmentProfiles',
  'customExercises',
  'importAliases',
];

export const DB_NAME = 'coachchch';

/** The on-device working copy (§6.1). Only user-defined equipment profiles live here. */
export class CoachchchDB extends Dexie {
  trainees!: Table<Trainee, string>;
  programs!: Table<Program, string>;
  sessions!: Table<Session, string>;
  equipmentProfiles!: Table<EquipmentProfile, string>;
  customExercises!: Table<Exercise, string>;
  importAliases!: Table<ImportAlias, string>;
  kv!: Table<KvRow, string>;

  constructor(name: string = DB_NAME) {
    super(name);
    this.version(1).stores({
      trainees: '&id',
      programs: '&id, traineeId',
      sessions: '&id, traineeId, date',
      equipmentProfiles: '&id',
      customExercises: '&id',
      kv: '&key',
    });
    this.version(2).stores({
      importAliases: '&id, [source+externalName]',
    });
  }

  entityTable<K extends EntityTableName>(name: K): Table<EntityMap[K], string> {
    return this.table(name);
  }
}
