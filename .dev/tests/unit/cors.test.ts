import { describe, expect, test } from 'bun:test';
import { classifyOrigin } from '../../../packages/server/src/classify-origin';
import { corsGate } from '../../../packages/server/src/cors-gate';
import { resolveServerConfig } from '../../../packages/server/src/resolve-server-config';
import { withCorsHeaders } from '../../../packages/server/src/with-cors-headers';

const SERVER = 'https://server.example.ts.net:8443';
const CLIENT = 'https://client.example.ts.net';
const EVIL = 'https://evil.example';
const ALLOW = [SERVER, CLIENT];

function req(path: string, init: RequestInit & { origin?: string } = {}): Request {
  const headers = new Headers(init.headers);
  if (init.origin) headers.set('origin', init.origin);
  return new Request(`${SERVER}${path}`, { ...init, headers });
}

describe('classifyOrigin', () => {
  test('no Origin header is not a browser CSRF vector', () => {
    expect(classifyOrigin(req('/api/trpc/x', { method: 'POST' }), ALLOW)).toBe('no-origin');
  });
  test('same-origin and allowlisted origins pass, others denied', () => {
    expect(classifyOrigin(req('/api/trpc/x', { origin: SERVER }), [])).toBe('same-origin');
    expect(classifyOrigin(req('/api/trpc/x', { origin: CLIENT }), ALLOW)).toBe('allowed');
    expect(classifyOrigin(req('/api/trpc/x', { origin: EVIL }), ALLOW)).toBe('denied');
    // Empty allowlist = same-origin only.
    expect(classifyOrigin(req('/api/trpc/x', { origin: CLIENT }), [])).toBe('denied');
    // Sandboxed-frame opaque origin is never trusted.
    expect(classifyOrigin(req('/api/trpc/x', { origin: 'null' }), ALLOW)).toBe('denied');
    // Subdomain/suffix lookalikes do not match an exact origin.
    expect(
      classifyOrigin(
        req('/api/trpc/x', { origin: 'https://client.example.ts.net.evil.example' }),
        ALLOW,
      ),
    ).toBe('denied');
  });
});

describe('corsGate preflight', () => {
  const preflight = (origin: string, extra: Record<string, string> = {}) =>
    req('/api/trpc/setup.status', {
      method: 'OPTIONS',
      origin,
      headers: {
        'access-control-request-method': 'POST',
        'access-control-request-headers': 'content-type, x-trpc-source, x-evil-header',
        ...extra,
      },
    });

  test('trusted origin gets exact-origin credentialed preflight', async () => {
    const res = corsGate(preflight(CLIENT), ALLOW);
    expect(res?.status).toBe(204);
    expect(res?.headers.get('access-control-allow-origin')).toBe(CLIENT);
    expect(res?.headers.get('access-control-allow-credentials')).toBe('true');
    expect(res?.headers.get('access-control-allow-methods')).toContain('POST');
    const allowed = res?.headers.get('access-control-allow-headers') ?? '';
    expect(allowed).toBe('content-type, x-trpc-source');
    expect(res?.headers.get('vary')).toContain('Origin');
  });

  test('untrusted origin preflight is refused without CORS headers', () => {
    const res = corsGate(preflight(EVIL), ALLOW);
    expect(res?.status).toBe(403);
    expect(res?.headers.get('access-control-allow-origin')).toBeNull();
    expect(res?.headers.get('access-control-allow-credentials')).toBeNull();
  });

  test('private-network preflight opt-in only for trusted origins', () => {
    const pna = { 'access-control-request-private-network': 'true' };
    expect(
      corsGate(preflight(CLIENT, pna), ALLOW)?.headers.get('access-control-allow-private-network'),
    ).toBe('true');
    expect(
      corsGate(preflight(EVIL, pna), ALLOW)?.headers.get('access-control-allow-private-network'),
    ).toBeNull();
  });
});

describe('corsGate CSRF / CSWSH', () => {
  test('cross-origin mutation from untrusted origin is refused before routing', () => {
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE']) {
      expect(corsGate(req('/api/trpc/x', { method, origin: EVIL }), ALLOW)?.status).toBe(403);
      expect(
        corsGate(req('/api/auth/sign-in/email', { method, origin: EVIL }), ALLOW)?.status,
      ).toBe(403);
    }
  });
  test('trusted, same-origin and no-origin mutations proceed', () => {
    expect(corsGate(req('/api/trpc/x', { method: 'POST', origin: CLIENT }), ALLOW)).toBeNull();
    expect(corsGate(req('/api/trpc/x', { method: 'POST', origin: SERVER }), [])).toBeNull();
    expect(corsGate(req('/api/trpc/x', { method: 'POST' }), [])).toBeNull();
  });
  test('WebSocket upgrade and SSE from untrusted origin are refused', () => {
    const ws = req('/api/terminal', { origin: EVIL, headers: { upgrade: 'websocket' } });
    expect(corsGate(ws, ALLOW)?.status).toBe(403);
    const wsTrusted = req('/api/terminal', { origin: CLIENT, headers: { upgrade: 'websocket' } });
    expect(corsGate(wsTrusted, ALLOW)).toBeNull();
    expect(corsGate(req('/api/acp/events?sessionId=1', { origin: EVIL }), ALLOW)?.status).toBe(403);
    expect(corsGate(req('/api/acp/events?sessionId=1', { origin: CLIENT }), ALLOW)).toBeNull();
  });
  test('plain cross-origin GET proceeds (browser cannot read it without CORS)', () => {
    expect(corsGate(req('/api/trpc/x', { origin: EVIL }), ALLOW)).toBeNull();
    expect(corsGate(req('/api/health', { method: 'POST', origin: EVIL }), ALLOW)).toBeNull();
    expect(corsGate(req('/index.html', { method: 'POST', origin: EVIL }), ALLOW)).toBeNull();
  });
});

describe('withCorsHeaders', () => {
  test('trusted origin: exact echo + credentials, never wildcard', () => {
    const res = withCorsHeaders(
      req('/api/auth/get-session', { origin: CLIENT }),
      Response.json({ ok: true }),
      ALLOW,
    );
    expect(res.headers.get('access-control-allow-origin')).toBe(CLIENT);
    expect(res.headers.get('access-control-allow-origin')).not.toBe('*');
    expect(res.headers.get('access-control-allow-credentials')).toBe('true');
    expect(res.headers.get('access-control-expose-headers')).toContain('content-range');
  });
  test('untrusted origin: downstream wildcard stripped, no credentials', () => {
    const downstream = new Response('segment', {
      headers: { 'access-control-allow-origin': '*' },
    });
    const res = withCorsHeaders(req('/api/video/x.ts', { origin: EVIL }), downstream, ALLOW);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
    expect(res.headers.get('access-control-allow-credentials')).toBeNull();
  });
  test('no-origin and health responses pass through untouched', () => {
    const plain = Response.json({ ok: true });
    expect(withCorsHeaders(req('/api/trpc/x'), plain, ALLOW)).toBe(plain);
    const health = Response.json({ ok: true }, { headers: { 'access-control-allow-origin': '*' } });
    const res = withCorsHeaders(req('/api/health', { origin: EVIL }), health, ALLOW);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(res.headers.get('access-control-allow-credentials')).toBeNull();
  });
});

describe('native client origins (#1899)', () => {
  test('server trusts native origins by default; preflight is credentialed exact-origin', () => {
    const config = resolveServerConfig({ PUBLIC_URL: 'http://127.0.0.1:3001' });
    for (const origin of [
      'http://tauri.localhost',
      'https://tauri.localhost',
      'tauri://localhost',
    ]) {
      expect(config.trustedOrigins).toContain(origin);
      const res = corsGate(
        new Request('http://127.0.0.1:3001/api/trpc/setup.status', {
          method: 'OPTIONS',
          headers: {
            origin,
            'access-control-request-method': 'POST',
            'access-control-request-headers': 'content-type',
          },
        }),
        config.trustedOrigins,
      );
      expect(res?.status).toBe(204);
      expect(res?.headers.get('access-control-allow-origin')).toBe(origin);
      expect(res?.headers.get('access-control-allow-credentials')).toBe('true');
    }
  });
  test('health: trusted native origin gets credentialed echo, others wildcard', () => {
    const config = resolveServerConfig({ PUBLIC_URL: 'http://127.0.0.1:3001' });
    const health = () => Response.json({ ok: true });
    const trusted = withCorsHeaders(
      new Request('http://127.0.0.1:3001/api/health', {
        headers: { origin: 'http://tauri.localhost' },
      }),
      health(),
      config.trustedOrigins,
    );
    expect(trusted.headers.get('access-control-allow-origin')).toBe('http://tauri.localhost');
    expect(trusted.headers.get('access-control-allow-credentials')).toBe('true');
    const other = withCorsHeaders(req('/api/health', { origin: EVIL }), health(), ALLOW);
    expect(other.headers.get('access-control-allow-origin')).toBe('*');
    expect(other.headers.get('access-control-allow-credentials')).toBeNull();
  });
});

describe('cookie policy derivation (resolveServerConfig)', () => {
  const Secret = 'x'.repeat(64);
  test('loopback default derives SameSite=None; Secure for native pairing', () => {
    // The native shell origin is cross-site to the local server;
    // Lax would withhold the session cookie on its POSTs (#1899).
    // Loopback is a trustworthy context, so Secure is honoured.
    const config = resolveServerConfig({});
    expect(config.cookieSameSite).toBe('none');
    expect(config.cookieSecure).toBe(true);
    expect(config.warnings).toEqual([]);
    const local = resolveServerConfig({ PUBLIC_URL: 'http://127.0.0.1:3001' });
    expect(local.cookieSameSite).toBe('none');
    expect(local.cookieSecure).toBe(true);
  });
  test('https public URL + trusted remote client derives SameSite=None; Secure', () => {
    const config = resolveServerConfig({
      NODE_ENV: 'production',
      PUBLIC_URL: SERVER,
      TRUSTED_ORIGINS: CLIENT,
      BETTER_AUTH_SECRET: Secret,
    });
    expect(config.cookieSameSite).toBe('none');
    expect(config.cookieSecure).toBe(true);
    expect(config.warnings).toEqual([]);
    expect(config.trustedOrigins).toContain(CLIENT);
  });
  test('http public URL + remote client warns instead of silently dropping session', () => {
    const config = resolveServerConfig({
      PUBLIC_URL: 'http://192.168.1.10:3001',
      TRUSTED_ORIGINS: 'http://192.168.1.20:5173',
    });
    expect(config.cookieSameSite).toBe('lax');
    expect(config.warnings.join(' ')).toContain('SameSite');
    expect(config.warnings.join(' ')).toContain('plaintext');
  });
  test('explicit override is honoured and validated', () => {
    const config = resolveServerConfig({
      PUBLIC_URL: SERVER,
      TRUSTED_ORIGINS: CLIENT,
      DOCKFLOW_COOKIE_SAMESITE: 'strict',
      BETTER_AUTH_SECRET: Secret,
    });
    expect(config.cookieSameSite).toBe('strict');
    expect(config.warnings.join(' ')).toContain('SameSite=strict');
    expect(
      resolveServerConfig({
        PUBLIC_URL: 'http://127.0.0.1:3001',
        DOCKFLOW_COOKIE_SAMESITE: 'none',
      }).cookieSecure,
    ).toBe(true);
    expect(() =>
      resolveServerConfig({
        PUBLIC_URL: 'http://192.168.1.10:3001',
        DOCKFLOW_COOKIE_SAMESITE: 'none',
      }),
    ).toThrow('https or loopback PUBLIC_URL');
    expect(() => resolveServerConfig({ DOCKFLOW_COOKIE_SAMESITE: 'sometimes' })).toThrow(
      'DOCKFLOW_COOKIE_SAMESITE',
    );
  });
  test('wildcard trusted origins are refused', () => {
    expect(() => resolveServerConfig({ TRUSTED_ORIGINS: '*' })).toThrow('exact origins');
    expect(() => resolveServerConfig({ TRUSTED_ORIGINS: 'https://*.example' })).toThrow(
      'exact origins',
    );
  });
});
