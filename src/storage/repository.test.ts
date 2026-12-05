// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { uuidv7 } from '../domain/ids';
import { DEFAULT_SETTINGS } from '../domain/schema/settings';
import { makeSession, makeSet, makeTrainee } from '../domain/test-fixtures';
import { getBackupState } from './backup-state';
import { setup } from './test-helpers';

const draftTrainee = () => {
  const { createdAt: _c, updatedAt: _u, ...draft } = makeTrainee();
  return draft;
};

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
});
