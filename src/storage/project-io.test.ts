// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { uuidv7 } from '../domain/ids';
import type { EquipmentProfile } from '../domain/schema/equipment';
import type { Exercise } from '../domain/schema/exercise';
import {
  makeImportAlias,
  makeProject,
  makeSession,
  makeSet,
  makeTrainee,
  T0,
} from '../domain/test-fixtures';
import { getBackupState, markExported, markFirstPromptShown } from './backup-state';
import { encrypt } from './crypto';
import {
  exportProject,
  exportTrainee,
  fileName,
  mergeInto,
  readProjectFile,
  replaceAll,
  serialize,
} from './project-io';
import { makeProgram, setup } from './test-helpers';

const OPTS = { appVersion: '0.1.0' };
const NOW = new Date('2026-12-04T13:30:00Z');

const customExercise = (profileId: string | null): Exercise => ({
  id: `custom:${uuidv7()}`,
  createdAt: T0,
  updatedAt: T0,
  name: { 'zh-TW': '測試動作' },
  primaryMuscles: [],
  secondaryMuscles: [],
  equipment: [],
  mechanic: null,
  loadType: 'load',
  defaultEquipmentProfileId: profileId,
  unilateral: false,
  reportedAt: null,
});

const userProfile = (): EquipmentProfile => ({
  id: uuidv7(),
  createdAt: T0,
  updatedAt: T0,
  name: 'A 健身房啞鈴',
  unit: 'lb',
  mode: 'step',
  min: 5,
  max: 100,
  step: 5,
});

async function seed() {
  const ctx = setup();
  const { repo } = ctx;
  const p1 = await repo.save('equipmentProfiles', userProfile());
  const p2 = await repo.save('equipmentProfiles', userProfile());
  await repo.save('equipmentProfiles', userProfile());
  const ex1 = await repo.save('customExercises', customExercise(p2.id));
  const ex2 = await repo.save('customExercises', customExercise(null));
  await repo.save('customExercises', customExercise(null));
  const a = await repo.save(
    'trainees',
    makeTrainee({
      nickname: '測試阿明',
      equipmentOverrides: [
        { exerciseId: 'db_bench_press', equipmentProfileId: 'builtin:lb_dumbbell' },
      ],
      manual1RM: [
        { exerciseId: 'bb_back_squat', load: { value: 100, unit: 'kg' }, date: '2026-11-01' },
      ],
      weeklyMuscleTargets: { chest: 14, calves: 8 },
    }),
  );
  const b = await repo.save('trainees', makeTrainee({ nickname: '測試小華' }));
  const progA = await repo.save(
    'programs',
    makeProgram(a.id, { exerciseId: ex1.id, equipmentProfileId: p1.id }),
  );
  await repo.save('programs', makeProgram(b.id));
  await repo.save('programs', makeProgram(null));
  const sessA = makeSession(a.id, '2026-12-01', [makeSet()], {}, ex2.id);
  const entry = sessA.entries[0];
  if (entry) {
    entry.substitutedFrom = 'bb_back_squat';
    entry.equipmentProfileId = 'builtin:kg_barbell';
  }
  await repo.save('sessions', sessA);
  await repo.save('sessions', makeSession(b.id, '2026-12-01', [makeSet()]));
  return { ...ctx, a, b, p1, p2, ex1, ex2, progA };
}

describe('exportProject', () => {
  it('produces a valid project file with the owner and mode', async () => {
    const { repo } = await seed();
    await repo.saveSettings({ ...(await repo.getSettings()), ownerName: '測試教練', mode: 'solo' });
    const p = await exportProject(repo, OPTS, NOW);
    expect(p).toMatchObject({
      $schema: 'https://coachchch.hui.art/schema/coachchch.v4.schema.json',
      scope: 'project',
      exportedAt: '2026-12-04T13:30:00.000Z',
      exportedBy: { mode: 'solo', name: '測試教練' },
      meta: { lastExportAt: '2026-12-04T13:30:00.000Z' },
    });
    expect(p.trainees).toHaveLength(2);
    expect(p.programs).toHaveLength(3);
    expect(p.importAliases).toEqual([]);
  });

  it('falls back to coach mode and no name', async () => {
    const { repo, db } = await seed();
    const { mode: _m, ...rest } = await repo.getSettings();
    await db.kv.put({ key: 'settings', value: rest });
    expect((await exportProject(repo, OPTS, NOW)).exportedBy).toEqual({ mode: 'coach', name: '' });
  });

  it('drops expired tombstones but keeps recent ones', async () => {
    const { repo, a, b } = await seed();
    await repo.remove('trainees', a.id);
    const soon = await exportProject(repo, OPTS, new Date('2026-12-05T00:00:00Z'));
    expect(soon.trainees).toHaveLength(2);
    const later = await exportProject(repo, OPTS, new Date('2027-06-01T00:00:00Z'));
    expect(later.trainees.map((t) => t.id)).toEqual([b.id]);
  });
});

describe('exportTrainee', () => {
  it('includes only that trainee and what they reference', async () => {
    const { repo, a, p1, p2, ex1, ex2, progA } = await seed();
    const f = await exportTrainee(repo, a.id, OPTS, NOW);
    expect(f.scope).toBe('trainee');
    expect(f.trainees.map((t) => t.id)).toEqual([a.id]);
    expect(f.trainees[0]?.weeklyMuscleTargets).toEqual({ chest: 14, calves: 8 });
    expect(f.programs.map((p) => p.id)).toEqual([progA.id]);
    expect(f.sessions).toHaveLength(1);
    expect(f.customExercises.map((e) => e.id).sort()).toEqual([ex1.id, ex2.id].sort());
    expect(f.equipmentProfiles.map((p) => p.id).sort()).toEqual([p1.id, p2.id].sort());
  });

  it('throws for a missing or deleted trainee', async () => {
    const { repo, a } = await seed();
    await expect(exportTrainee(repo, uuidv7(), OPTS, NOW)).rejects.toThrow(/not found/);
    await repo.remove('trainees', a.id);
    await expect(exportTrainee(repo, a.id, OPTS, NOW)).rejects.toThrow(/not found/);
  });
});

describe('fileName and serialize', () => {
  const p = makeProject({
    exportedAt: '2026-12-04T13:30:00Z',
    exportedBy: { mode: 'coach', name: '呆拿 教練' },
  });

  it('names project files after the owner', () => {
    expect(fileName(p)).toBe('coachchch_呆拿-教練_2026-12-04.coachchch');
    expect(fileName({ ...p, exportedBy: { mode: 'coach', name: '' } })).toBe(
      'coachchch_2026-12-04.coachchch',
    );
    expect(fileName({ ...p, exportedBy: { mode: 'coach', name: 'a/b:c*?' } })).toBe(
      'coachchch_abc_2026-12-04.coachchch',
    );
  });

  it('names trainee files after the trainee', () => {
    const t = makeTrainee({ nickname: '測試阿明' });
    expect(fileName({ ...p, scope: 'trainee', trainees: [t] })).toBe(
      'coachchch_測試阿明_2026-12-04.coachchch',
    );
    expect(fileName({ ...p, scope: 'trainee', trainees: [] })).toBe(
      'coachchch_2026-12-04.coachchch',
    );
  });

  it('serializes as compact JSON with a trailing newline', () => {
    const text = serialize(makeProject());
    expect(text.startsWith('{"format"')).toBe(true);
    expect(text.includes('\n  ')).toBe(false);
    expect(text.endsWith('}\n')).toBe(true);
  });
});

describe('readProjectFile', () => {
  it('reads a plain compact file', async () => {
    expect(await readProjectFile(serialize(makeProject()))).toMatchObject({
      ok: true,
      encrypted: false,
    });
  });

  it('reads a legacy 2-space indented file', async () => {
    const legacyPretty = JSON.stringify(makeProject(), null, 2) + '\n';
    expect(await readProjectFile(legacyPretty)).toMatchObject({
      ok: true,
      encrypted: false,
    });
  });

  it('reports each failure kind', async () => {
    expect(await readProjectFile('{nope')).toEqual({
      ok: false,
      error: 'invalid_json',
      issues: [],
    });
    expect(await readProjectFile('{"format":"other"}')).toMatchObject({ error: 'unknown_format' });
    expect(await readProjectFile('{"format":"coachchch","schemaVersion":5}')).toMatchObject({
      error: 'newer_version',
    });
    const bad = await readProjectFile(
      JSON.stringify({ ...makeProject(), trainees: [{ id: 'x' }] }),
    );
    expect(bad.ok).toBe(false);
    if (!bad.ok) {
      expect(bad.error).toBe('invalid');
      expect(bad.issues.some((i) => i.path.startsWith('trainees.0'))).toBe(true);
    }
  });

  it('handles encrypted files', async () => {
    const text = serialize(await encrypt(serialize(makeProject()), 'password1', 1000));
    expect(await readProjectFile(text)).toMatchObject({ ok: false, error: 'password_required' });
    expect(await readProjectFile(text, 'password2')).toMatchObject({ error: 'wrong_password' });
    expect(await readProjectFile(text, 'password1')).toMatchObject({ ok: true, encrypted: true });
    const notJson = serialize(await encrypt('not json', 'password1', 1000));
    expect(await readProjectFile(notJson, 'password1')).toMatchObject({ error: 'invalid_json' });
    expect(await readProjectFile('{"format":"coachchch-encrypted"}', 'x')).toMatchObject({
      error: 'unknown_format',
    });
  });
});

describe('replaceAll', () => {
  it('round-trips an export into another database', async () => {
    const { repo } = await seed();
    const exported = await exportProject(repo, OPTS, NOW);
    const read = await readProjectFile(serialize(exported));
    if (!read.ok) throw new Error('read failed');

    const target = setup();
    await markFirstPromptShown(target.db);
    const backup = vi.fn(async () => undefined);
    await replaceAll(target.repo, read.project, { backup });
    expect(backup).toHaveBeenCalledOnce();
    expect(await exportProject(target.repo, OPTS, NOW)).toEqual(exported);
    expect(await getBackupState(target.db)).toMatchObject({
      changedCount: 0,
      lastExportAt: exported.exportedAt,
      firstPromptShown: true,
    });
  });

  it('changes nothing when the backup fails', async () => {
    const { repo, db } = await seed();
    const before = await db.trainees.count();
    const backup = async () => {
      throw new Error('disk full');
    };
    await expect(replaceAll(repo, makeProject(), { backup })).rejects.toThrow('disk full');
    expect(await db.trainees.count()).toBe(before);
  });

  it('refuses trainee files', async () => {
    const { repo } = setup();
    const backup = vi.fn(async () => undefined);
    await expect(replaceAll(repo, makeProject({ scope: 'trainee' }), { backup })).rejects.toThrow();
    expect(backup).not.toHaveBeenCalled();
  });

  it('works on a database without prior backup state', async () => {
    const { repo, db } = setup();
    await replaceAll(repo, makeProject(), { backup: async () => undefined });
    expect((await getBackupState(db)).firstPromptShown).toBe(false);
  });
});

describe('mergeInto', () => {
  it('adds, updates and reports conflicts, keeping local settings', async () => {
    const { repo, db, a, b } = await seed();
    await repo.saveSettings({ ...(await repo.getSettings()), displayUnit: 'lb' });
    const incoming = await exportProject(repo, OPTS, NOW);
    const find = (id: string) => {
      const t = incoming.trainees.find((x) => x.id === id);
      if (!t) throw new Error('missing');
      return t;
    };
    const file = {
      ...incoming,
      settings: { ...incoming.settings, displayUnit: 'kg' as const },
      trainees: [
        { ...find(a.id), notes: '新備註', updatedAt: '2027-01-01T00:00:00Z' },
        { ...find(b.id), notes: '舊', updatedAt: '2020-01-01T00:00:00Z' },
        makeTrainee({ nickname: '測試新人' }),
      ],
    };
    await markExported(db, NOW);
    expect(await mergeInto(repo, file, NOW)).toEqual({ added: 1, updated: 1, conflicts: 1 });
    expect((await repo.get('trainees', a.id))?.notes).toBe('新備註');
    expect((await repo.get('trainees', b.id))?.notes).toBe('');
    expect((await repo.getSettings()).displayUnit).toBe('lb');
    expect((await getBackupState(db)).changedCount).toBe(2);
  });

  it('exports, replaces, and merges importAliases across project files', async () => {
    const { repo } = setup();
    const alias1 = await repo.save(
      'importAliases',
      makeImportAlias({ source: 'hevy', externalName: '闊背肌下拉' }),
    );
    const exported = await exportProject(repo, OPTS, NOW);
    expect(exported.importAliases).toHaveLength(1);
    expect(exported.importAliases[0]?.id).toBe(alias1.id);

    const { repo: repo2 } = setup();
    await replaceAll(repo2, exported, { backup: async () => undefined });
    expect((await repo2.list('importAliases')).map((a) => a.id)).toEqual([alias1.id]);

    const alias2 = makeImportAlias({ source: 'gymwork', externalName: '高位划船機' });
    const summary = await mergeInto(repo2, makeProject({ importAliases: [alias2] }), NOW);
    expect(summary).toEqual({ added: 1, updated: 0, conflicts: 0 });
    expect(await repo2.list('importAliases')).toHaveLength(2);
  });
});
