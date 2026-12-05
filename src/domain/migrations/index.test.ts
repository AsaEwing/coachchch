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
    expect(() => migrate({ format: 'coachchch', schemaVersion: 4 })).toThrow(NewerVersionError);
  });

  it('migrates v1 and v2 project files to v3 and updates $schema URL', () => {
    const v1 = {
      ...makeProject(),
      $schema: 'https://coachchch.hui.art/schema/coachchch.v1.schema.json',
      schemaVersion: 1,
    };
    const fromV1 = parseProjectFile(v1);
    expect(fromV1.ok).toBe(true);
    if (fromV1.ok) {
      expect(fromV1.data.schemaVersion).toBe(3);
      expect(fromV1.data.$schema).toBe('https://coachchch.hui.art/schema/coachchch.v3.schema.json');
    }

    const v2 = {
      ...makeProject(),
      $schema: 'https://coachchch.hui.art/schema/coachchch.v2.schema.json',
      schemaVersion: 2,
    };
    const fromV2 = parseProjectFile(v2);
    expect(fromV2.ok).toBe(true);
    if (fromV2.ok) {
      expect(fromV2.data.schemaVersion).toBe(3);
      expect(fromV2.data.$schema).toBe('https://coachchch.hui.art/schema/coachchch.v3.schema.json');
    }

    const v2NoSchema = parseProjectFile({ ...makeProject(), schemaVersion: 2 });
    expect(v2NoSchema.ok).toBe(true);
    const v1NoSchema = parseProjectFile({ ...makeProject(), schemaVersion: 1 });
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
