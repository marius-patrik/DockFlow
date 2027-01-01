import { describe, expect, test } from 'bun:test';
import { decideSignupAllowed } from '../../../packages/server/src/decide-signup-allowed';
import {
  resolveServerConfig,
  resolveServerPort,
  resolveServeTargetPort,
} from '../../../packages/server/src/resolve-server-config';

const SECRET = 'x'.repeat(64);

describe('resolveServerConfig', () => {
  test('dev defaults keep the loopback proxy flow', () => {
    const config = resolveServerConfig({});
    expect(config.host).toBe('127.0.0.1');
    expect(config.port).toBe(3001);
    expect(config.publicUrl).toBe('http://127.0.0.1:5173');
    expect(config.trustedOrigins).toContain('http://127.0.0.1:5173');
    expect(config.trustedOrigins).toContain('http://127.0.0.1:3001');
    expect(config.trustedOrigins).toContain('http://tauri.localhost');
    expect(config.trustedOrigins).toContain('https://tauri.localhost');
    expect(config.trustedOrigins).toContain('tauri://localhost');
    expect(config.signupMode).toBe('bootstrap');
    expect(config.authSecret).toBeUndefined();
  });

  test('HOST/PORT/PUBLIC_URL drive bind, public origin and trusted origins', () => {
    const config = resolveServerConfig({
      NODE_ENV: 'production',
      HOST: '0.0.0.0',
      PORT: '8080',
      PUBLIC_URL: 'https://dock.example.ts.net:8443/some/path',
      TRUSTED_ORIGINS: 'https://other.example, https://dock.example.ts.net:8443',
      BETTER_AUTH_SECRET: SECRET,
    });
    expect(config.host).toBe('0.0.0.0');
    expect(config.port).toBe(8080);
    expect(config.publicUrl).toBe('https://dock.example.ts.net:8443');
    expect(config.trustedOrigins).toEqual([
      'https://dock.example.ts.net:8443',
      'http://127.0.0.1:8080',
      'http://localhost:8080',
      'http://tauri.localhost',
      'https://tauri.localhost',
      'tauri://localhost',
      'https://other.example',
    ]);
  });

  test('production public URL derives from HOST/PORT; legacy env names work', () => {
    const config = resolveServerConfig({
      NODE_ENV: 'production',
      API_HOST: '100.64.0.5',
      API_PORT: '4000',
      BETTER_AUTH_SECRET: SECRET,
    });
    expect(config.publicUrl).toBe('http://100.64.0.5:4000');
    const legacy = resolveServerConfig({
      BETTER_AUTH_URL: 'https://legacy.example',
      BETTER_AUTH_TRUSTED_ORIGINS: 'https://extra.example',
    });
    expect(legacy.publicUrl).toBe('https://legacy.example');
    expect(legacy.trustedOrigins).toContain('https://extra.example');
  });

  test('fails fast without a real secret in production or on a non-loopback bind', () => {
    expect(() => resolveServerConfig({ NODE_ENV: 'production' })).toThrow('BETTER_AUTH_SECRET');
    expect(() =>
      resolveServerConfig({ NODE_ENV: 'production', BETTER_AUTH_SECRET: 'short' }),
    ).toThrow('BETTER_AUTH_SECRET');
    expect(() =>
      resolveServerConfig({
        NODE_ENV: 'production',
        BETTER_AUTH_SECRET: 'replace-with-a-long-random-secret',
      }),
    ).toThrow('BETTER_AUTH_SECRET');
    expect(() => resolveServerConfig({ HOST: '0.0.0.0' })).toThrow('BETTER_AUTH_SECRET');
    expect(resolveServerConfig({ HOST: '0.0.0.0', BETTER_AUTH_SECRET: SECRET }).host).toBe(
      '0.0.0.0',
    );
  });

  test('rejects invalid port, public URL, trusted origin and signup mode', () => {
    expect(() => resolveServerConfig({ PORT: 'nope' })).toThrow('PORT');
    expect(() => resolveServerConfig({ PORT: '70000' })).toThrow('PORT');
    expect(() => resolveServerConfig({ PUBLIC_URL: 'not a url' })).toThrow('PUBLIC_URL');
    expect(() => resolveServerConfig({ PUBLIC_URL: 'https://u:p@host.example' })).toThrow(
      'credentials',
    );
    expect(() => resolveServerConfig({ TRUSTED_ORIGINS: 'ftp://host.example' })).toThrow(
      'TRUSTED_ORIGINS',
    );
    expect(() => resolveServerConfig({ DOCKFLOW_SIGNUP: 'sometimes' })).toThrow('DOCKFLOW_SIGNUP');
  });
});

describe('decideSignupAllowed', () => {
  const base = { existingUserCount: 0, email: 'owner@example.com', ownerEmail: null };
  test('bootstrap allows only the first account', () => {
    expect(decideSignupAllowed({ ...base, mode: 'bootstrap' })).toBe(true);
    expect(decideSignupAllowed({ ...base, mode: 'bootstrap', existingUserCount: 1 })).toBe(false);
  });
  test('bootstrap with a configured owner email allows only that email', () => {
    const owner = { ...base, mode: 'bootstrap' as const, ownerEmail: 'owner@example.com' };
    expect(decideSignupAllowed(owner)).toBe(true);
    expect(decideSignupAllowed({ ...owner, email: 'stranger@example.com' })).toBe(false);
    expect(decideSignupAllowed({ ...owner, email: ' Owner@Example.com ' })).toBe(true);
  });
  test('closed refuses everyone, open allows everyone', () => {
    expect(decideSignupAllowed({ ...base, mode: 'closed' })).toBe(false);
    expect(decideSignupAllowed({ ...base, mode: 'open', existingUserCount: 9 })).toBe(true);
  });
});

describe('resolveServerPort / resolveServeTargetPort', () => {
  test('PORT wins over legacy API_PORT; API_PORT alone and default still work', () => {
    expect(resolveServerPort({ PORT: '8080', API_PORT: '4000' })).toBe(8080);
    expect(resolveServerPort({ API_PORT: '4000' })).toBe(4000);
    expect(resolveServerPort({})).toBe(3001);
    expect(resolveServerPort({ PORT: ' 8080 ' })).toBe(8080);
    expect(() => resolveServerPort({ PORT: 'nope', API_PORT: '4000' })).toThrow('PORT');
  });

  test('serve target: explicit wins, then PORT, else the dev client port', () => {
    expect(resolveServeTargetPort({ PORT: '8080' }, 9000)).toBe(9000);
    expect(resolveServeTargetPort({ PORT: '8080' })).toBe(8080);
    expect(resolveServeTargetPort({ API_PORT: '4000' })).toBe(5173);
    expect(resolveServeTargetPort({})).toBe(5173);
  });
});
