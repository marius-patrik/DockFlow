import { describe, expect, test } from 'bun:test';
import {
  base64ToBytes,
  base64UrlToBytes,
  buildEncryptedExport,
  bytesToBase64,
  bytesToBase64Url,
  createVault,
  DEFAULT_GENERATOR_OPTIONS,
  decryptItemPayload,
  encryptItemPayload,
  generatePassword,
  generateRecoveryKey,
  hibpCountInRange,
  hibpRangeForPassword,
  openEncryptedExport,
  parseRecoveryKey,
  passwordStrength,
  randomBytes,
  rewrapVaultKey,
  rotateRecoveryKey,
  unlockVault,
  unlockVaultWithRecoveryKey,
  utf8,
} from '@dockflow/plugin-keychain/functions/keychain-crypto';
import type { KdfParams, LoginPayload } from '@dockflow/plugin-keychain/functions/keychain-types';

/** Cheap Argon2id so the suite stays fast; production params are stronger. */
const CHEAP_KDF: KdfParams = {
  algorithm: 'argon2id',
  t: 1,
  m: 8 * 1024,
  p: 1,
  dkLen: 32,
  version: 1,
};

const payload: LoginPayload = {
  password: 's3cret-value',
  notes: 'héllo wörld',
  totp: null,
};

describe('encoding helpers', () => {
  test('base64 and base64url round-trip arbitrary bytes', () => {
    const bytes = randomBytes(64);
    expect(base64ToBytes(bytesToBase64(bytes))).toEqual(bytes);
    const url = bytesToBase64Url(bytes);
    expect(url.match(/[^A-Za-z0-9_-]/g) ?? []).toEqual([]);
    expect(base64UrlToBytes(url)).toEqual(bytes);
    expect(utf8('héllo')).toEqual(new TextEncoder().encode('héllo'));
  });

  test('randomBytes length and uniqueness', () => {
    expect(randomBytes(32)).toHaveLength(32);
    expect(randomBytes(32)).not.toEqual(randomBytes(32));
  });
});

describe('recovery key', () => {
  test('format, round-trip, tolerant parsing', () => {
    const { display, bytes } = generateRecoveryKey();
    expect(display).toMatch(/^[0-9A-Z]{4}(-[0-9A-Z]{4}){7}$/);
    expect(parseRecoveryKey(display)).toEqual(bytes);
    expect(parseRecoveryKey(display.toLowerCase().replaceAll('-', ' '))).toEqual(bytes);
  });

  test('rejects wrong length and invalid characters', () => {
    expect(() => parseRecoveryKey('AAAA')).toThrow();
    expect(() => parseRecoveryKey('!!!!-!!!!-!!!!-!!!!-!!!!-!!!!-!!!!-!!!!')).toThrow();
  });
});

describe('vault lifecycle', () => {
  test('create -> unlock by password and recovery; wrong secrets fail', async () => {
    const created = await createVault('correct horse battery staple', CHEAP_KDF);
    expect(await unlockVault(created.record, 'correct horse battery staple')).toEqual(
      created.vaultKey,
    );
    expect(unlockVaultWithRecoveryKey(created.record, created.recoveryKeyDisplay)).toEqual(
      created.vaultKey,
    );
    await expect(unlockVault(created.record, 'wrong password')).rejects.toThrow();
    expect(() =>
      unlockVaultWithRecoveryKey(created.record, 'AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA-AAAA'),
    ).toThrow();
  });

  test('rewrap changes the password; rotate changes the recovery key', async () => {
    const created = await createVault('old password', CHEAP_KDF);
    const rewrapped = await rewrapVaultKey(created.vaultKey, 'new password', CHEAP_KDF);
    expect(await unlockVault(rewrapped, 'new password')).toEqual(created.vaultKey);
    await expect(unlockVault(rewrapped, 'old password')).rejects.toThrow();

    const rotated = rotateRecoveryKey(created.vaultKey);
    expect(unlockVaultWithRecoveryKey(rotated, rotated.recoveryKeyDisplay)).toEqual(
      created.vaultKey,
    );
    expect(() => unlockVaultWithRecoveryKey(rotated, created.recoveryKeyDisplay)).toThrow();
  });
});

describe('item payloads', () => {
  test('round-trip, fresh nonce, AAD binds id+type, tamper fails', async () => {
    const { vaultKey } = await createVault('pw', CHEAP_KDF);
    const ciphertext = encryptItemPayload(vaultKey, 'item-1', 'login', payload);
    expect(ciphertext.match(/^[A-Za-z0-9+/=]+$/)?.[0]).toBe(ciphertext);
    expect(decryptItemPayload(vaultKey, 'item-1', 'login', ciphertext)).toEqual(payload);
    expect(encryptItemPayload(vaultKey, 'item-1', 'login', payload)).not.toBe(ciphertext);
    expect(() => decryptItemPayload(vaultKey, 'item-2', 'login', ciphertext)).toThrow();
    expect(() => decryptItemPayload(vaultKey, 'item-1', 'note', ciphertext)).toThrow();
    const bytes = base64ToBytes(ciphertext);
    bytes[bytes.length - 1]! ^= 1;
    expect(() => decryptItemPayload(vaultKey, 'item-1', 'login', bytesToBase64(bytes))).toThrow();
  });
});

describe('encrypted export', () => {
  test('export password recovers the vault key; wrong password fails', async () => {
    const created = await createVault('pw', CHEAP_KDF);
    const exported = await buildEncryptedExport(created.vaultKey, [], 'export pw', CHEAP_KDF);
    expect(exported.format).toBe('dockflow-keychain-export');
    expect(await openEncryptedExport(exported, 'export pw')).toEqual(created.vaultKey);
    await expect(openEncryptedExport(exported, 'nope')).rejects.toThrow();
  }, 30_000);
});

describe('generator + strength + HIBP', () => {
  test('generatePassword honours length and character sets', () => {
    const password = generatePassword(DEFAULT_GENERATOR_OPTIONS);
    expect(password).toHaveLength(20);
    expect(password).toMatch(/[a-z]/);
    expect(password).toMatch(/[A-Z]/);
    expect(password).toMatch(/[0-9]/);
    const digitsOnly = generatePassword({
      length: 12,
      lowercase: false,
      uppercase: false,
      digits: true,
      symbols: false,
      avoidAmbiguous: true,
    });
    expect(digitsOnly).toMatch(/^[2-9]{12}$/);
    expect(() =>
      generatePassword({
        length: 12,
        lowercase: false,
        uppercase: false,
        digits: false,
        symbols: false,
        avoidAmbiguous: false,
      }),
    ).toThrow();
  });

  test('passwordStrength caps common passwords, rates strong ones', () => {
    expect(passwordStrength('').score).toBe(0);
    expect(passwordStrength('password').score).toBe(0);
    expect(passwordStrength('correct horse battery staple 2026!').score).toBeGreaterThanOrEqual(3);
  });

  test('HIBP range split is k-anonymous and counts parse', async () => {
    const { prefix, suffix } = await hibpRangeForPassword('password');
    // SHA-1('password') = 5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8
    expect(prefix).toBe('5BAA6');
    expect(suffix).toBe('1E4C9B93F3F0682250B6CF8331B7EE68FD8');
    expect(hibpCountInRange(`${suffix}:12345\nOTHER:1`, suffix)).toBe(12345);
    expect(hibpCountInRange('OTHER:1', suffix)).toBe(0);
  });
});
