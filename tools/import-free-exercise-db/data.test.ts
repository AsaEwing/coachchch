// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Validates the committed exercise data (runs in CI through npm test).
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BUILTIN_EQUIPMENT_PROFILES } from '../../src/domain/equipment';
import { searchExercises, validateLibraryAliases } from '../../src/domain/library';
import { LibraryExercise } from '../../src/domain/schema/library';
import { matchExercise } from '../../src/domain/text-import/match';
import type { Curation } from './convert';

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const files = readdirSync('data/exercises').filter((f) => f.endsWith('.json'));
const exercises = files.map((f) => ({ file: f, data: readJson(`data/exercises/${f}`) }));
const curations = readJson('data/exercise-curation.json') as Curation[];
const retired = readJson('data/exercise-ids-retired.json') as string[];
const lock = readJson('tools/import-free-exercise-db/source.lock.json') as { commit: string };

describe('data/exercises', () => {
  const parsed = exercises.map(({ file, data }) => ({ file, ex: LibraryExercise.parse(data) }));

  it('every file passes the schema and is named after its id', () => {
    expect(parsed.length).toBeGreaterThan(800);
    for (const { file, ex } of parsed) expect(file).toBe(`${ex.id}.json`);
  });
  it('ids are unique and never retired ones', () => {
    const ids = parsed.map((p) => p.ex.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(retired).not.toContain(id);
  });
  it('free-exercise-db source ids are unique and pinned, and coachchch entries are CC0-1.0', () => {
    const imported = parsed.filter(
      (
        p,
      ): p is {
        file: string;
        ex: LibraryExercise & { source: { name: 'free-exercise-db'; id: string; commit: string } };
      } => p.ex.source.name === 'free-exercise-db',
    );
    const authored = parsed.filter((p) => p.ex.source.name === 'coachchch');

    const src = imported.map((p) => p.ex.source.id);
    expect(new Set(src).size).toBe(src.length);
    for (const { ex } of imported) expect(ex.source.commit).toBe(lock.commit);

    expect(authored.length).toBeGreaterThanOrEqual(1);
    for (const { ex } of authored) {
      expect(ex.source).toEqual({ name: 'coachchch', license: 'CC0-1.0' });
      expect(ex.instructions.en.length).toBeGreaterThan(0);
      expect(ex.instructions['zh-TW']?.length ?? 0).toBeGreaterThan(0);
    }
  });
  it('default equipment profiles exist', () => {
    const known = new Set(BUILTIN_EQUIPMENT_PROFILES.map((p) => p.id));
    for (const { ex } of parsed) {
      if (ex.defaultEquipmentProfileId) expect(known).toContain(ex.defaultEquipmentProfileId);
    }
  });
  it('the default tier matches the curation file (plus coachchch defaults) and has 150–250 entries', () => {
    const defaults = parsed.filter((p) => p.ex.tier === 'default');
    expect(defaults.length).toBeGreaterThanOrEqual(150);
    expect(defaults.length).toBeLessThanOrEqual(250);
    const importedDefaults = defaults.filter((p) => p.ex.source.name === 'free-exercise-db');
    expect(importedDefaults.map((p) => p.ex.id).sort()).toEqual(curations.map((c) => c.id).sort());
    for (const c of curations) {
      const ex = importedDefaults.find((p) => p.ex.id === c.id)!.ex;
      expect(ex.source.name === 'free-exercise-db' && ex.source.id).toBe(c.sourceId);
      expect(ex.name['zh-TW']).toBe(c.zh);
    }
  });
  it('aliases are non-empty, unique within each language, and never collide with names or other aliases', () => {
    expect(validateLibraryAliases(parsed.map((p) => p.ex))).toEqual([]);
  });
  it('rejects empty, duplicate, and colliding aliases in schema and library validation', () => {
    const sample = parsed[0]!.ex;
    expect(LibraryExercise.safeParse({ ...sample, aliases: { 'zh-TW': [''] } }).success).toBe(
      false,
    );
    expect(LibraryExercise.safeParse({ ...sample, aliases: { 'zh-TW': ['   '] } }).success).toBe(
      false,
    );
    expect(
      LibraryExercise.safeParse({ ...sample, aliases: { 'zh-TW': ['重複別名', '重複別名'] } })
        .success,
    ).toBe(false);

    const a = {
      id: 'ex_a',
      name: { 'zh-TW': '坐姿胸推機', en: 'Machine Bench Press' },
      aliases: { 'zh-TW': ['機械式臥推'] },
    };
    expect(
      validateLibraryAliases([
        a,
        { id: 'ex_b', name: { en: 'Other' }, aliases: { 'zh-TW': ['  '] } },
      ]),
    ).toHaveLength(1);
    expect(
      validateLibraryAliases([{ ...a, aliases: { 'zh-TW': ['機械式臥推', '機械式 臥推'] } }]),
    ).toHaveLength(1);
    expect(
      validateLibraryAliases([
        a,
        { id: 'ex_b', name: { en: 'Other' }, aliases: { 'zh-TW': ['坐姿胸推機'] } },
      ]),
    ).toHaveLength(1);
    expect(
      validateLibraryAliases([
        a,
        { id: 'ex_b', name: { en: 'Other' }, aliases: { 'zh-TW': ['機械式臥推'] } },
      ]),
    ).toHaveLength(1);
  });
  it('matches and searches all 6 real Gymwork report names against the committed library', () => {
    const realLib = parsed.map((p) => p.ex);
    const cases: readonly (readonly [string, string])[] = [
      ['單臂滑輪划船', 'cable_single_arm_row'],
      ['機械式臥推', 'machine_chest_press'],
      ['滑輪繩索下壓', 'cable_rope_pushdown'],
      ['下斜胸推機', 'leverage_decline_chest_press'],
      ['靠胸啞鈴後三角飛鳥', 'dumbbell_lying_rear_lateral_raise'],
      ['單臂滑輪側平舉', 'cable_one_arm_lateral_raise'],
    ];
    for (const [externalName, expectedId] of cases) {
      const matched = matchExercise(externalName, undefined, realLib, [], 'gymwork');
      expect(matched.status, externalName).toBe('matched');
      expect(matched.exerciseId, externalName).toBe(expectedId);
      const found = searchExercises(realLib, externalName);
      expect(
        found.some((e) => e.id === expectedId),
        `search:${externalName}`,
      ).toBe(true);
    }
  });
  it('zh-TW names are unique across all exercises', () => {
    const zhNames = parsed.map((p) => p.ex.name['zh-TW']).filter((n): n is string => Boolean(n));
    expect(new Set(zhNames).size).toBe(zhNames.length);
  });
  it('Bulgarian split squat zh-TW and en aliases match and search default-tier db_split_squat', () => {
    const realLib = parsed.map((p) => p.ex);
    const target = realLib.find((e) => e.id === 'db_split_squat');
    expect(target?.tier).toBe('default');
    for (const query of [
      '保加利亞分腿蹲',
      '後腳抬高分腿蹲',
      'Bulgarian Split Squat',
      'Rear Foot Elevated Split Squat',
    ]) {
      const matched = matchExercise(query, undefined, realLib, []);
      expect(matched.status, query).toBe('matched');
      expect(matched.exerciseId, query).toBe('db_split_squat');
      const found = searchExercises(realLib, query, { tier: 'default' });
      expect(
        found.some((e) => e.id === 'db_split_squat'),
        `search:${query}`,
      ).toBe(true);
    }
  });
});
