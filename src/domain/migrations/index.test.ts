// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { makeProject } from '../test-fixtures';
import { migrate, NewerVersionError, parseProjectFile, UnknownFormatError } from './index';

describe('migrate', () => {
  it('passes current files through', () => {
    const p = makeProject();
    expect(migrate(p)).toBe(p);
  });

  it('rejects unknown formats', () => {
    for (const bad of [
      null,
      [],
      'x',
      { format: 'other', schemaVersion: 1 },
      { format: 'coachchch', schemaVersion: 0 },
      { format: 'coachchch', schemaVersion: '1' },
      { format: 'coachchch', schemaVersion: 1.5 },
    ]) {
      expect(() => migrate(bad)).toThrow(UnknownFormatError);
    }
  });

  it('rejects newer versions', () => {
    expect(() => migrate({ format: 'coachchch', schemaVersion: 5 })).toThrow(NewerVersionError);
  });

  it('migrates v1, v2, and v3 project files to v4, populating importAliases and updating $schema URL', () => {
    const { importAliases: _omit, ...baseWithoutAliases } = makeProject();

    const v1 = {
      ...baseWithoutAliases,
      $schema: 'https://coachchch.hui.art/schema/coachchch.v1.schema.json',
      schemaVersion: 1,
    };
    const fromV1 = parseProjectFile(v1);
    expect(fromV1.ok).toBe(true);
    if (fromV1.ok) {
      expect(fromV1.data.schemaVersion).toBe(4);
      expect(fromV1.data.importAliases).toEqual([]);
      expect(fromV1.data.$schema).toBe('https://coachchch.hui.art/schema/coachchch.v4.schema.json');
    }

    const v2 = {
      ...baseWithoutAliases,
      $schema: 'https://coachchch.hui.art/schema/coachchch.v2.schema.json',
      schemaVersion: 2,
    };
    const fromV2 = parseProjectFile(v2);
    expect(fromV2.ok).toBe(true);
    if (fromV2.ok) {
      expect(fromV2.data.schemaVersion).toBe(4);
      expect(fromV2.data.importAliases).toEqual([]);
      expect(fromV2.data.$schema).toBe('https://coachchch.hui.art/schema/coachchch.v4.schema.json');
    }

    const v3 = {
      ...baseWithoutAliases,
      $schema: 'https://coachchch.hui.art/schema/coachchch.v3.schema.json',
      schemaVersion: 3,
    };
    const fromV3 = parseProjectFile(v3);
    expect(fromV3.ok).toBe(true);
    if (fromV3.ok) {
      expect(fromV3.data.schemaVersion).toBe(4);
      expect(fromV3.data.importAliases).toEqual([]);
      expect(fromV3.data.$schema).toBe('https://coachchch.hui.art/schema/coachchch.v4.schema.json');
    }

    // Preserves pre-existing importAliases if present and handles missing $schema on v1/v2/v3
    const v3NoSchema = parseProjectFile({ ...makeProject(), schemaVersion: 3 });
    expect(v3NoSchema.ok).toBe(true);
    const v2NoSchema = parseProjectFile({ ...baseWithoutAliases, schemaVersion: 2 });
    expect(v2NoSchema.ok).toBe(true);
    const v1NoSchema = parseProjectFile({ ...baseWithoutAliases, schemaVersion: 1 });
    expect(v1NoSchema.ok).toBe(true);
  });

  it('runs migrations step by step', () => {
    const registry = {
      1: (d: Record<string, unknown>) => ({ ...d, a: 1 }),
      2: (d: Record<string, unknown>) => ({ ...d, b: (d.a as number) + 1 }),
    };
    expect(migrate({ format: 'coachchch', schemaVersion: 1 }, registry, 3)).toEqual({
      format: 'coachchch',
      schemaVersion: 3,
      a: 1,
      b: 2,
    });
  });

  it('fails loudly when a migration is missing', () => {
    expect(() => migrate({ format: 'coachchch', schemaVersion: 1 }, {}, 2)).toThrow(
      /Missing migration/,
    );
  });
});

describe('parseProjectFile', () => {
  it('accepts a valid file', () => {
    expect(parseProjectFile(makeProject()).ok).toBe(true);
  });

  it('reports why a file is rejected', () => {
    expect(parseProjectFile({ format: 'x' })).toEqual({
      ok: false,
      reason: 'unknown_format',
      issues: [],
    });
    expect(parseProjectFile({ format: 'coachchch', schemaVersion: 9 })).toEqual({
      ok: false,
      reason: 'newer_version',
      issues: [],
    });
    const bad = parseProjectFile({
      ...makeProject(),
      settings: { ...makeProject().settings, displayUnit: 'stone' },
    });
    expect(bad.ok).toBe(false);
    if (!bad.ok) expect(bad.issues[0]?.path).toBe('settings.displayUnit');
  });
});
