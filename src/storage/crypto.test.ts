// SPDX-License-Identifier: AGPL-3.0-or-later
// Copyright (C) 2026 Kuo Shu-Hui and coachchch contributors
// @vitest-environment node
import { describe, expect, it } from 'vitest';
import {
  decrypt,
  encrypt,
  EncryptedEnvelope,
  looksEncrypted,
  PBKDF2_ITERATIONS,
  validatePassword,
  WrongPasswordError,
} from './crypto';

const FAST = 1_000;

describe('crypto', () => {
  it('round-trips text, including non-ASCII', async () => {
    const env = await encrypt('{"nickname":"測試阿明"}', 'correct horse', FAST);
    expect(EncryptedEnvelope.parse(env)).toEqual(env);
    expect(env.kdf.iterations).toBe(FAST);
    expect(await decrypt(env, 'correct horse')).toBe('{"nickname":"測試阿明"}');
  });

  it('uses fresh salt and IV each time', async () => {
    const a = await encrypt('x', 'password1', FAST);
    const b = await encrypt('x', 'password1', FAST);
    expect(a.kdf.salt).not.toBe(b.kdf.salt);
    expect(a.cipher.iv).not.toBe(b.cipher.iv);
  });

  it('rejects a wrong password or tampered data', async () => {
    const env = await encrypt('secret', 'password1', FAST);
    await expect(decrypt(env, 'password2')).rejects.toBeInstanceOf(WrongPasswordError);
    const tampered = { ...env, data: env.data.slice(0, -4) + 'AAAA' };
    await expect(decrypt(tampered, 'password1')).rejects.toBeInstanceOf(WrongPasswordError);
  });

  it('defaults to 600,000 PBKDF2 iterations (§6.6)', async () => {
    expect(PBKDF2_ITERATIONS).toBe(600_000);
    const env = await encrypt('x', 'password1');
    expect(env.kdf.iterations).toBe(600_000);
  });

  it('handles large payloads', async () => {
    const big = 'a'.repeat(200_000);
    expect(await decrypt(await encrypt(big, 'password1', FAST), 'password1')).toBe(big);
  });

  it('validates passwords by characters, not bytes', () => {
    expect(validatePassword('1234567')).toBe('too_short');
    expect(validatePassword('12345678')).toBeNull();
    expect(validatePassword('密碼密碼密碼密碼')).toBeNull();
    expect(validatePassword('🔒🔒🔒🔒🔒🔒🔒')).toBe('too_short');
  });

  it('recognises the envelope and refuses absurd iteration counts', async () => {
    const env = await encrypt('x', 'password1', FAST);
    expect(looksEncrypted(env)).toBe(true);
    expect(looksEncrypted({ format: 'coachchch' })).toBe(false);
    expect(looksEncrypted(null)).toBe(false);
    const huge = { ...env, kdf: { ...env.kdf, iterations: 1e9 } };
    expect(EncryptedEnvelope.safeParse(huge).success).toBe(false);
  });
});
