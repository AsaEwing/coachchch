// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// Validates the committed exercise data (runs in CI through npm test).
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LibraryExercise } from '../../src/domain/schema/library';
import { BUILTIN_EQUIPMENT_PROFILES } from '../../src/domain/equipment';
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
  it('source ids are unique and come from the pinned commit', () => {
    const src = parsed.map((p) => p.ex.source.id);
    expect(new Set(src).size).toBe(src.length);
    for (const { ex } of parsed) expect(ex.source.commit).toBe(lock.commit);
  });
  it('default equipment profiles exist', () => {
    const known = new Set(BUILTIN_EQUIPMENT_PROFILES.map((p) => p.id));
    for (const { ex } of parsed) {
      if (ex.defaultEquipmentProfileId) expect(known).toContain(ex.defaultEquipmentProfileId);
    }
  });
  it('the default tier matches the curation file and has 150–250 entries', () => {
    const defaults = parsed.filter((p) => p.ex.tier === 'default');
    expect(defaults.length).toBeGreaterThanOrEqual(150);
    expect(defaults.length).toBeLessThanOrEqual(250);
    expect(defaults.map((p) => p.ex.id).sort()).toEqual(curations.map((c) => c.id).sort());
    for (const c of curations) {
      const ex = defaults.find((p) => p.ex.id === c.id)!.ex;
      expect(ex.source.id).toBe(c.sourceId);
      expect(ex.name['zh-TW']).toBe(c.zh);
    }
  });
});
