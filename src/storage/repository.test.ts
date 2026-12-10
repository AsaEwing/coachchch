// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '../domain/ids';
import type { Exercise } from '../domain/schema/exercise';
import { DEFAULT_SETTINGS } from '../domain/schema/settings';
import { makeImportAlias, makeSession, makeSet, makeTrainee } from '../domain/test-fixtures';
import { getBackupState } from './backup-state';
import type { Draft } from './repository';
import { setup } from './test-helpers';

const draftTrainee = () => {
  const { createdAt: _c, updatedAt: _u, ...draft } = makeTrainee();
  return draft;
};

const draftCustomExercise = (): Draft<Exercise> => ({
  id: `custom:${uuidv7()}`,
  name: { 'zh-TW': '自訂下拉' },
  primaryMuscles: [],
  secondaryMuscles: [],
  equipment: ['cable'],
  mechanic: null,
  loadType: 'load',
  defaultEquipmentProfileId: null,
  unilateral: false,
  reportedAt: null,
});

describe('Repository', () => {
  it('stamps createdAt and updatedAt, keeping createdAt on update', async () => {
    const { repo, clock } = setup();
    const saved = await repo.save('trainees', draftTrainee());
    expect(saved.createdAt).toBe('2026-12-01T10:00:00.000Z');
    clock.advanceDays(1);
    const updated = await repo.save('trainees', { ...saved, nickname: '改名' });
    expect(updated.createdAt).toBe(saved.createdAt);
    expect(updated.updatedAt).toBe('2026-12-02T10:00:00.000Z');
    expect((await repo.get('trainees', saved.id))?.nickname).toBe('改名');
  });

  it('keeps a createdAt supplied by the caller for new records', async () => {
    const { repo } = setup();
    const saved = await repo.save('trainees', {
      ...draftTrainee(),
      createdAt: '2025-01-01T00:00:00Z',
    });
    expect(saved.createdAt).toBe('2025-01-01T00:00:00Z');
  });

  it('rejects invalid data without writing', async () => {
    const { repo, db } = setup();
    await expect(repo.save('trainees', { ...draftTrainee(), nickname: '' })).rejects.toThrow();
    expect(await db.trainees.count()).toBe(0);
    expect((await getBackupState(db)).changedCount).toBe(0);
  });

  it('counts each changed entity once', async () => {
    const { repo, db } = setup();
    const t = await repo.save('trainees', draftTrainee());
    await repo.save('trainees', { ...t, notes: 'a' });
    await repo.save('trainees', { ...t, notes: 'b' });
    await repo.save('trainees', draftTrainee());
    const state = await getBackupState(db);
    expect(state.changedCount).toBe(2);
    expect(state.dirtySince).toBe('2026-12-01T10:00:00.000Z');
  });

  it('soft deletes with a tombstone hidden from reads', async () => {
    const { repo, db, clock } = setup();
    const t = await repo.save('trainees', draftTrainee());
    clock.advanceDays(1);
    expect(await repo.remove('trainees', t.id)).toBe(true);
    expect(await repo.remove('trainees', t.id)).toBe(false);
    expect(await repo.remove('trainees', uuidv7())).toBe(false);
    expect(await repo.get('trainees', t.id)).toBeUndefined();
    expect(await repo.list('trainees')).toEqual([]);
    const raw = await db.trainees.get(t.id);
    expect(raw?.deletedAt).toBe('2026-12-02T10:00:00.000Z');
    expect(raw?.updatedAt).toBe(raw?.deletedAt);
  });

  it('lists a trainee’s live sessions by date', async () => {
    const { repo } = setup();
    const t = await repo.save('trainees', draftTrainee());
    const other = await repo.save('trainees', draftTrainee());
    const late = makeSession(t.id, '2026-11-20', [makeSet()]);
    const early = makeSession(t.id, '2026-11-10', [makeSet()]);
    const gone = makeSession(t.id, '2026-11-15', [makeSet()]);
    for (const s of [late, early, gone, makeSession(other.id, '2026-11-12', [])]) {
      await repo.save('sessions', s);
    }
    await repo.remove('sessions', gone.id);
    expect((await repo.sessionsOf(t.id)).map((s) => s.date)).toEqual(['2026-11-10', '2026-11-20']);
  });

  it('purges tombstones older than 90 days', async () => {
    const { repo, db, clock } = setup();
    const old = await repo.save('trainees', draftTrainee());
    const recent = await repo.save('trainees', draftTrainee());
    await repo.remove('trainees', old.id);
    clock.advanceDays(60);
    await repo.remove('trainees', recent.id);
    clock.advanceDays(31);
    expect(await repo.purgeExpiredTombstones()).toBe(1);
    expect((await db.trainees.toArray()).map((t) => t.id)).toEqual([recent.id]);
  });

  it('settings default, save, and ignore corrupt stored values', async () => {
    const { repo, db } = setup();
    expect(await repo.getSettings()).toEqual(DEFAULT_SETTINGS);
    const saved = await repo.saveSettings({
      ...DEFAULT_SETTINGS,
      ownerName: '測試教練',
      backupReminderDays: null,
    });
    expect(await repo.getSettings()).toEqual(saved);
    expect((await getBackupState(db)).changedCount).toBe(1);
    await expect(
      repo.saveSettings({ ...DEFAULT_SETTINGS, backupReminderDays: 31 }),
    ).rejects.toThrow();
    await db.kv.put({ key: 'settings', value: { locale: 'xx' } });
    expect(await repo.getSettings()).toEqual(DEFAULT_SETTINGS);
  });

  it('updateSettings merges concurrent patches atomically', async () => {
    const { repo } = setup();
    await Promise.all([
      repo.updateSettings({ displayUnit: 'lb' }),
      repo.updateSettings({ e1rmFormula: 'brzycki' }),
      repo.updateSettings({ defaultRestSec: 120 }),
    ]);
    expect(await repo.getSettings()).toMatchObject({
      displayUnit: 'lb',
      e1rmFormula: 'brzycki',
      defaultRestSec: 120,
    });
  });

  it('stores and clears device-local soloTraineeId in kv', async () => {
    const { repo } = setup();
    expect(await repo.getSoloTraineeId()).toBeNull();
    const id = uuidv7();
    await repo.setSoloTraineeId(id);
    expect(await repo.getSoloTraineeId()).toBe(id);
    await repo.setSoloTraineeId(null);
    expect(await repo.getSoloTraineeId()).toBeNull();
  });

  it('saveImport writes customExercises, session, and importAliases atomically', async () => {
    const { repo, db } = setup();
    const traineeId = uuidv7();
    const customEx = draftCustomExercise();
    const {
      createdAt: _sc,
      updatedAt: _su,
      ...session
    } = makeSession(traineeId, '2026-12-01', [makeSet()]);
    const {
      createdAt: _ac,
      updatedAt: _au,
      ...alias
    } = makeImportAlias({
      exerciseId: customEx.id,
    });

    const saved = await repo.saveImport({
      newCustomExercises: [customEx],
      session,
      aliasesToSave: [alias],
    });

    expect(saved.id).toBe(session.id);
    expect(await db.customExercises.count()).toBe(1);
    expect(await db.sessions.count()).toBe(1);
    expect(await db.importAliases.count()).toBe(1);
    expect((await getBackupState(db)).changedCount).toBe(3);
  });

  it('saveImport rolls back customExercises and sessions when writing importAliases fails', async () => {
    const { repo, db } = setup();
    const traineeId = uuidv7();
    const customEx = draftCustomExercise();
    const {
      createdAt: _sc,
      updatedAt: _su,
      ...session
    } = makeSession(traineeId, '2026-12-01', [makeSet()]);
    const {
      createdAt: _ac,
      updatedAt: _au,
      ...alias
    } = makeImportAlias({
      exerciseId: customEx.id,
    });

    // 1. Rollback on validation failure while writing importAliases
    await expect(
      repo.saveImport({
        newCustomExercises: [customEx],
        session,
        aliasesToSave: [{ ...alias, externalName: '' }],
      }),
    ).rejects.toThrow();

    expect(await db.customExercises.count()).toBe(0);
    expect(await db.sessions.count()).toBe(0);
    expect(await db.importAliases.count()).toBe(0);
    expect((await getBackupState(db)).changedCount).toBe(0);

    // 2. Rollback on IndexedDB write failure when putting into importAliases
    const failWrite = () => {
      throw new Error('simulated importAliases write failure');
    };
    db.importAliases.hook('creating', failWrite);

    try {
      await expect(
        repo.saveImport({
          newCustomExercises: [customEx],
          session,
          aliasesToSave: [alias],
        }),
      ).rejects.toThrow('simulated importAliases write failure');
    } finally {
      db.importAliases.hook('creating').unsubscribe(failWrite);
    }

    expect(await db.customExercises.count()).toBe(0);
    expect(await db.sessions.count()).toBe(0);
    expect(await db.importAliases.count()).toBe(0);
    expect((await getBackupState(db)).changedCount).toBe(0);
  });

  it('saveImport persists device-local unmatchedImportNames (deduped, capped at 200) and customExerciseOrigins atomically', async () => {
    const { repo, db } = setup();
    const traineeId = uuidv7();
    const customEx1 = draftCustomExercise();
    const customEx2 = draftCustomExercise();
    const {
      createdAt: _c1,
      updatedAt: _u1,
      ...s1
    } = makeSession(traineeId, '2026-12-01', [makeSet()]);
    const {
      createdAt: _c2,
      updatedAt: _u2,
      ...s2
    } = makeSession(traineeId, '2026-12-02', [makeSet()]);

    expect(await repo.getUnmatchedImportNames()).toEqual([]);
    expect(await repo.getCustomExerciseOrigins()).toEqual({});

    await repo.saveImport({
      newCustomExercises: [customEx1],
      session: s1,
      aliasesToSave: [],
      customOrigin: 'hevy',
      unmatchedToRecord: [
        { source: 'hevy', name: '單臂飛鳥', outcome: 'custom' },
        { source: 'hevy', name: '神秘划船', outcome: 'skipped' },
      ],
    });

    expect(await repo.getCustomExerciseOrigins()).toEqual({ [customEx1.id]: 'hevy' });
    const first = await repo.getUnmatchedImportNames();
    expect(first.map((r) => [r.source, r.name, r.outcome])).toEqual([
      ['hevy', '單臂飛鳥', 'custom'],
      ['hevy', '神秘划船', 'skipped'],
    ]);

    // Second import merges, dedupes, and enforces 200 cap
    const bulk = Array.from({ length: 205 }, (_, i) => ({
      source: 'gymwork' as const,
      name: `Gymwork Ex ${i}`,
      outcome: 'skipped' as const,
    }));
    await repo.saveImport({
      newCustomExercises: [customEx2],
      session: s2,
      aliasesToSave: [],
      customOrigin: 'gymwork',
      unmatchedToRecord: [{ source: 'hevy', name: '神秘划船', outcome: 'custom' }, ...bulk],
    });
    expect(await repo.getCustomExerciseOrigins()).toEqual({
      [customEx1.id]: 'hevy',
      [customEx2.id]: 'gymwork',
    });
    const afterBulk = await repo.getUnmatchedImportNames();
    expect(afterBulk).toHaveLength(200);
    expect(afterBulk[afterBulk.length - 1]!.name).toBe('Gymwork Ex 204');

    // Malformed kv values are ignored defensively
    await db.kv.put({
      key: 'unmatchedImportNames',
      value: ['bad', { source: 'invalid', name: 'x', outcome: 'custom', recordedAt: 't' }],
    });
    await db.kv.put({
      key: 'customExerciseOrigins',
      value: { ok: 'hevy', bad: 'other' },
    });
    expect(await repo.getUnmatchedImportNames()).toEqual([]);
    expect(await repo.getCustomExerciseOrigins()).toEqual({ ok: 'hevy' });
  });

  it('defaults device-local autoProgression to true and persists false/true toggles in kv', async () => {
    const { repo } = setup();
    expect(await repo.getAutoProgression()).toBe(true);
    await repo.setAutoProgression(false);
    expect(await repo.getAutoProgression()).toBe(false);
    await repo.setAutoProgression(true);
    expect(await repo.getAutoProgression()).toBe(true);
  });

  it('mergeCustomExercise rewrites all tables, cleans kv origins, tombstones custom exercise, and updates updatedAt atomically', async () => {
    const { db, repo, clock } = setup();
    const customEx = draftCustomExercise();
    const customNoOrigin = draftCustomExercise();
    const targetId = 'cable_single_arm_row';

    const trainee = await repo.save('trainees', {
      ...draftTrainee(),
      manual1RM: [
        { exerciseId: customEx.id, load: { value: 120, unit: 'lb' }, date: '2026-12-01' },
      ],
      equipmentOverrides: [{ exerciseId: customEx.id, equipmentProfileId: 'builtin:machine' }],
    });
    const draftProgram = (traineeId: string, exerciseId: string) => ({
      id: uuidv7(),
      traineeId,
      isTemplate: false,
      name: '測試課表',
      startDate: null,
      weeks: [
        {
          id: uuidv7(),
          index: 1,
          note: '',
          days: [
            {
              id: uuidv7(),
              index: 1,
              name: 'Day 1',
              slots: [
                {
                  id: uuidv7(),
                  order: 1,
                  exerciseId,
                  supersetGroup: null,
                  equipmentProfileId: null,
                  note: '',
                  sets: [],
                },
              ],
            },
          ],
        },
      ],
    });
    const prog = await repo.save('programs', draftProgram(trainee.id, customEx.id));
    const alias = await repo.save(
      'importAliases',
      makeImportAlias({ source: 'gymwork', externalName: '自訂下拉', exerciseId: customEx.id }),
    );
    const sessionDraft = makeSession(
      trainee.id,
      '2026-12-01',
      [makeSet({ actual: { reps: 10, load: { value: 35, unit: 'kg' }, rpe: null } })],
      {},
      customEx.id,
    );
    await repo.saveImport({
      newCustomExercises: [customEx],
      session: sessionDraft,
      aliasesToSave: [],
      customOrigin: 'gymwork',
    });
    await repo.save('customExercises', customNoOrigin);

    clock.advanceDays(2);
    const preview = await repo.mergeCustomExercise(customEx.id, targetId);
    expect(preview).toEqual({
      sessionCount: 1,
      programCount: 1,
      importAliasCount: 1,
      traineeCount: 1,
      conflicts: [],
    });

    // Tombstoned (NOT hard-deleted)
    expect(await repo.get('customExercises', customEx.id)).toBeUndefined();
    const rawCustom = await db.customExercises.get(customEx.id);
    expect(rawCustom?.deletedAt).toBe('2026-12-03T10:00:00.000Z');
    expect(rawCustom?.updatedAt).toBe('2026-12-03T10:00:00.000Z');

    // All references rewritten & updatedAt stamped
    const updatedSession = (await repo.get('sessions', sessionDraft.id))!;
    expect(updatedSession.entries[0]!.exerciseId).toBe(targetId);
    expect(updatedSession.updatedAt).toBe('2026-12-03T10:00:00.000Z');

    const updatedProgram = (await repo.get('programs', prog.id))!;
    expect(updatedProgram.weeks[0]!.days[0]!.slots[0]!.exerciseId).toBe(targetId);
    expect(updatedProgram.updatedAt).toBe('2026-12-03T10:00:00.000Z');

    const updatedAlias = (await repo.get('importAliases', alias.id))!;
    expect(updatedAlias.exerciseId).toBe(targetId);
    expect(updatedAlias.updatedAt).toBe('2026-12-03T10:00:00.000Z');

    const updatedTrainee = (await repo.get('trainees', trainee.id))!;
    expect(updatedTrainee.manual1RM[0]!.exerciseId).toBe(targetId);
    expect(updatedTrainee.manual1RM[0]!.load).toEqual({ value: 120, unit: 'lb' });
    expect(updatedTrainee.equipmentOverrides[0]!.exerciseId).toBe(targetId);
    expect(updatedTrainee.updatedAt).toBe('2026-12-03T10:00:00.000Z');

    // kv customExerciseOrigins cleaned up
    expect(await repo.getCustomExerciseOrigins()).toEqual({});

    // Also cover merging a custom exercise that has no kv origin entry
    await repo.mergeCustomExercise(customNoOrigin.id, targetId);
    expect(await repo.get('customExercises', customNoOrigin.id)).toBeUndefined();
  });

  it('mergeCustomExercise rolls back all tables cleanly if writing fails mid-transaction', async () => {
    const { db, repo } = setup();
    const customEx = draftCustomExercise();
    const trainee = await repo.save('trainees', draftTrainee());
    const prog = await repo.save('programs', {
      id: uuidv7(),
      traineeId: trainee.id,
      isTemplate: false,
      name: '回滾測試課表',
      startDate: null,
      weeks: [
        {
          id: uuidv7(),
          index: 1,
          note: '',
          days: [
            {
              id: uuidv7(),
              index: 1,
              name: 'Day 1',
              slots: [
                {
                  id: uuidv7(),
                  order: 1,
                  exerciseId: customEx.id,
                  supersetGroup: null,
                  equipmentProfileId: null,
                  note: '',
                  sets: [],
                },
              ],
            },
          ],
        },
      ],
    });
    const alias = await repo.save(
      'importAliases',
      makeImportAlias({ source: 'gymwork', externalName: '自訂下拉', exerciseId: customEx.id }),
    );
    const session = makeSession(
      trainee.id,
      '2026-12-01',
      [makeSet({ actual: { reps: 8, load: { value: 40, unit: 'kg' }, rpe: null } })],
      {},
      customEx.id,
    );
    await repo.saveImport({
      newCustomExercises: [customEx],
      session,
      aliasesToSave: [],
      customOrigin: 'gymwork',
    });

    // Fail right when tombstoning customExercises (after sessions, programs, importAliases were written)
    const failTombstone = () => {
      throw new Error('simulated tombstone write failure');
    };
    db.customExercises.hook('updating', failTombstone);
    try {
      await expect(repo.mergeCustomExercise(customEx.id, 'cable_single_arm_row')).rejects.toThrow(
        'simulated tombstone write failure',
      );
    } finally {
      db.customExercises.hook('updating').unsubscribe(failTombstone);
    }

    // Everything rolled back: zero partial writes across all tables and kv
    const liveCustom = await repo.get('customExercises', customEx.id);
    expect(liveCustom).toBeDefined();
    expect(liveCustom?.deletedAt).toBeUndefined();
    expect((await repo.get('sessions', session.id))!.entries[0]!.exerciseId).toBe(customEx.id);
    expect((await repo.get('programs', prog.id))!.weeks[0]!.days[0]!.slots[0]!.exerciseId).toBe(
      customEx.id,
    );
    expect((await repo.get('importAliases', alias.id))!.exerciseId).toBe(customEx.id);
    expect(await repo.getCustomExerciseOrigins()).toEqual({ [customEx.id]: 'gymwork' });
  });
});
