// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
import { describe, expect, it } from 'vitest';
import { isUuidV7, uuidv7 } from './ids';

describe('uuidv7', () => {
  it('produces RFC 9562 version 7 / variant 10 ids', () => {
    for (let i = 0; i < 50; i++) expect(isUuidV7(uuidv7())).toBe(true);
  });

  it('encodes the timestamp in the first 48 bits', () => {
    const id = uuidv7(Date.UTC(2030, 0, 1));
    const ms = parseInt(id.replace(/-/g, '').slice(0, 12), 16);
    expect(ms).toBe(Date.UTC(2030, 0, 1));
  });

  it('is strictly increasing within the same millisecond', () => {
    const t = Date.UTC(2031, 0, 1);
    const ids = Array.from({ length: 100 }, () => uuidv7(t));
    expect([...ids].sort()).toEqual(ids);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('stays increasing when the clock goes backwards', () => {
    const a = uuidv7(Date.UTC(2032, 0, 2));
    const b = uuidv7(Date.UTC(2032, 0, 1));
    expect(b > a).toBe(true);
  });

  it('rolls into the next millisecond when the counter overflows', () => {
    const t = Date.UTC(2033, 0, 1);
    const ids = Array.from({ length: 0x1001 + 1 }, () => uuidv7(t));
    const last = ids[ids.length - 1] as string;
    expect(parseInt(last.replace(/-/g, '').slice(0, 12), 16)).toBe(t + 1);
    expect([...ids].sort()).toEqual(ids);
  });

  it('rejects other formats', () => {
    expect(isUuidV7('00000000-0000-4000-8000-000000000000')).toBe(false);
    expect(isUuidV7('not-a-uuid')).toBe(false);
  });
});
