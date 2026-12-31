import { describe, expect, test } from 'bun:test';
import { resolvePasskeyConfig } from '../../../packages/server/src/resolve-passkey-config';

const desktop = {
  publicUrl: 'http://127.0.0.1:5173',
  trustedOrigins: [
    'http://127.0.0.1:5173',
    'http://127.0.0.1:3001',
    'http://localhost:3001',
    'https://desktop.example.ts.net:8443',
  ],
};

describe('resolvePasskeyConfig', () => {
  test('derives RP ID + origin from the single https trusted origin (desktop)', () => {
    expect(resolvePasskeyConfig({}, desktop)).toEqual({
      rpId: 'desktop.example.ts.net',
      origins: ['https://desktop.example.ts.net:8443'],
      source: 'derived',
    });
  });

  test('prefers the https PUBLIC_URL host when several https hosts are trusted', () => {
    const config = resolvePasskeyConfig(
      {},
      {
        publicUrl: 'https://app.example.com',
        trustedOrigins: ['https://app.example.com', 'https://other.example.net:8443'],
      },
    );
    expect(config?.rpId).toBe('app.example.com');
    expect(config?.origins).toEqual(['https://app.example.com']);
  });

  test('ambiguous multi-host https trust without https PUBLIC_URL stays off', () => {
    expect(
      resolvePasskeyConfig(
        {},
        {
          publicUrl: 'http://127.0.0.1:5173',
          trustedOrigins: ['https://a.example.net', 'https://b.example.net'],
        },
      ),
    ).toBeUndefined();
  });

  test('localhost PUBLIC_URL derives the localhost RP ID', () => {
    const config = resolvePasskeyConfig(
      {},
      {
        publicUrl: 'http://localhost:5173',
        trustedOrigins: ['http://localhost:5173', 'http://127.0.0.1:5173'],
      },
    );
    expect(config).toEqual({
      rpId: 'localhost',
      origins: ['http://localhost:5173'],
      source: 'derived',
    });
  });

  test('native shell origin never derives as the RP ID', () => {
    // resolve-server-config always trusts the Tauri shell origins for
    // credentialed CORS/CSRF; https://tauri.localhost must not become
    // the sole-https-host RP derivation or break localhost derivation.
    const shell = ['http://tauri.localhost', 'https://tauri.localhost'];
    expect(
      resolvePasskeyConfig(
        {},
        { publicUrl: 'http://localhost:3001', trustedOrigins: ['http://localhost:3001', ...shell] },
      ),
    ).toEqual({
      rpId: 'localhost',
      origins: ['http://localhost:3001', 'http://tauri.localhost'],
      source: 'derived',
    });
    expect(
      resolvePasskeyConfig(
        {},
        { publicUrl: 'http://127.0.0.1:3001', trustedOrigins: ['http://127.0.0.1:3001', ...shell] },
      ),
    ).toBeUndefined();
    expect(
      resolvePasskeyConfig(
        {},
        {
          publicUrl: 'http://127.0.0.1:5173',
          trustedOrigins: [...desktop.trustedOrigins, ...shell],
        },
      )?.rpId,
    ).toBe('desktop.example.ts.net');
  });

  test('plain loopback-IP deployment stays off', () => {
    expect(
      resolvePasskeyConfig(
        {},
        { publicUrl: 'http://127.0.0.1:5173', trustedOrigins: ['http://127.0.0.1:5173'] },
      ),
    ).toBeUndefined();
  });

  test('explicit env wins over derivation and allows subdomain origins', () => {
    const config = resolvePasskeyConfig(
      {
        PASSKEY_RP_ID: 'example.com',
        PASSKEY_ORIGIN: 'https://app.example.com,https://example.com',
      },
      desktop,
    );
    expect(config).toEqual({
      rpId: 'example.com',
      origins: ['https://app.example.com', 'https://example.com'],
      source: 'env',
    });
  });

  test('half-set explicit env fails closed', () => {
    expect(() => resolvePasskeyConfig({ PASSKEY_RP_ID: 'example.com' }, desktop)).toThrow(
      'must be set together',
    );
    expect(() =>
      resolvePasskeyConfig({ PASSKEY_ORIGIN: 'https://app.example.com' }, desktop),
    ).toThrow('must be set together');
  });

  test('explicit origin host outside the RP ID fails closed', () => {
    expect(() =>
      resolvePasskeyConfig(
        { PASSKEY_RP_ID: 'example.com', PASSKEY_ORIGIN: 'https://evil.example.net' },
        desktop,
      ),
    ).toThrow('does not match PASSKEY_RP_ID');
  });

  test('explicit plaintext non-localhost origin fails closed', () => {
    expect(() =>
      resolvePasskeyConfig(
        { PASSKEY_RP_ID: 'example.com', PASSKEY_ORIGIN: 'http://app.example.com' },
        desktop,
      ),
    ).toThrow('https required');
  });
});
