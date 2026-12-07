// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { mergeCollection, mergeProjects, purgeTombstones } from './merge';
import { makeImportAlias, makeProject, makeTrainee } from './test-fixtures';

const at = (d: string) => `2026-${d}T00:00:00Z`;

describe('mergeCollection', () => {
  const a = makeTrainee({ nickname: '甲', updatedAt: at('11-01') });
  const b = makeTrainee({ nickname: '乙', updatedAt: at('11-01') });

  it('adds items only on the incoming side', () => {
    const { items, summary } = mergeCollection([a], [b]);
    expect(items.map((t) => t.id)).toEqual([a.id, b.id]);
    expect(summary).toEqual({ added: 1, updated: 0, conflicts: 0 });
  });

  it('newer updatedAt wins', () => {
    const newer = { ...a, nickname: '甲2', updatedAt: at('11-05') };
    expect(mergeCollection([a], [newer])).toEqual({
      items: [newer],
      summary: { added: 0, updated: 1, conflicts: 0 },
    });
  });

  it('keeps the local copy when it is newer or equally new, counting a conflict', () => {
    const older = { ...a, nickname: '甲0', updatedAt: at('10-01') };
    expect(mergeCollection([a], [older])).toEqual({
      items: [a],
      summary: { added: 0, updated: 0, conflicts: 1 },
    });
    const tie = { ...a, nickname: '甲3' };
    expect(mergeCollection([a], [tie]).summary.conflicts).toBe(1);
  });

  it('identical items are a no-op', () => {
    expect(mergeCollection([a], [{ ...a }]).summary).toEqual({
      added: 0,
      updated: 0,
      conflicts: 0,
    });
  });

  it('a newer tombstone deletes; an older file cannot resurrect it', () => {
    const deleted = { ...a, deletedAt: at('11-10'), updatedAt: at('11-10') };
    expect(mergeCollection([a], [deleted]).items).toEqual([deleted]);
    expect(mergeCollection([deleted], [a]).items).toEqual([deleted]);
  });

  it('keeps incoming tombstones without counting them as added', () => {
    const deleted = { ...b, deletedAt: at('11-10') };
    expect(mergeCollection([], [deleted])).toEqual({
      items: [deleted],
      summary: { added: 0, updated: 0, conflicts: 0 },
    });
  });
});

describe('mergeProjects', () => {
  it('merges every collection including importAliases, keeps local settings and sums the summary', () => {
    const t1 = makeTrainee();
    const t2 = makeTrainee();
    const a1 = makeImportAlias({ externalName: '闊背肌下拉', updatedAt: at('11-01') });
    const a1Newer = { ...a1, exerciseId: 'cable_close_grip_pulldown', updatedAt: at('11-05') };
    const a2 = makeImportAlias({ source: 'gymwork', externalName: '二頭彎舉機' });
    const local = makeProject({ trainees: [t1], importAliases: [a1] });
    const incoming = makeProject({
      trainees: [t2],
      importAliases: [a1Newer, a2],
      settings: { ...local.settings, displayUnit: 'lb' },
    });
    const { result, summary } = mergeProjects(local, incoming);
    expect(result.trainees).toHaveLength(2);
    expect(result.importAliases).toEqual([a1Newer, a2]);
    expect(result.settings.displayUnit).toBe('kg');
    expect(summary).toEqual({ added: 2, updated: 1, conflicts: 0 });
  });
});

describe('purgeTombstones', () => {
  it('drops tombstones older than 90 days across trainees and importAliases', () => {
    const live = makeTrainee();
    const recent = makeTrainee({ deletedAt: at('10-01') });
    const old = makeTrainee({ deletedAt: '2026-08-01T00:00:00Z' });
    const liveAlias = makeImportAlias();
    const oldAlias = makeImportAlias({ deletedAt: '2026-08-01T00:00:00Z' });
    const result = purgeTombstones(
      makeProject({ trainees: [live, recent, old], importAliases: [liveAlias, oldAlias] }),
      new Date(at('12-04')),
    );
    expect(result.trainees).toEqual([live, recent]);
    expect(result.importAliases).toEqual([liveAlias]);
  });
});
