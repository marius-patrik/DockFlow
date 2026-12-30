import { describe, expect, test } from 'bun:test';
import { resolveHealth } from '../../../packages/server/src/resolve-health';
import { handshakeRemoteServer } from '../../../plugins/remote/functions/remote-servers/handshake-remote-server';
import { normalizeRemoteServerEntry } from '../../../plugins/remote/functions/remote-servers/normalize-remote-server-entry';
import { parseHealthDatabase } from '../../../plugins/remote/functions/remote-servers/parse-health-database';
import { probeRemoteServer } from '../../../plugins/remote/functions/remote-servers/probe-remote-server';
import { entryScriptUrls, isHealthyHealth, isParseableBundle } from '../../scripts/health-check';

describe('resolveHealth (/api/health contract)', () => {
  test('connected database is ok with HTTP 200', () => {
    expect(resolveHealth('connected')).toEqual({ ok: true, status: 200, database: 'connected' });
  });

  test('unreachable database is ok:false with HTTP 503', () => {
    expect(resolveHealth('unreachable')).toEqual({
      ok: false,
      status: 503,
      database: 'unreachable',
    });
  });

  test('not-configured database is ok:false with HTTP 503', () => {
    expect(resolveHealth('not-configured')).toEqual({
      ok: false,
      status: 503,
      database: 'not-configured',
    });
  });
});

describe('isHealthyHealth (supervisor probe, rollback-compatible)', () => {
  test('current healthy server passes', () => {
    expect(isHealthyHealth(200, { ok: true, database: 'connected' })).toBe(true);
  });

  test('current unhealthy server fails on status and ok', () => {
    expect(isHealthyHealth(503, { ok: false, database: 'unreachable' })).toBe(false);
    expect(isHealthyHealth(503, { ok: false, database: 'not-configured' })).toBe(false);
  });

  test('rolled-back server answering 200/ok:true with a dead database fails', () => {
    expect(isHealthyHealth(200, { ok: true, database: 'unreachable' })).toBe(false);
    expect(isHealthyHealth(200, { ok: true, database: 'not-configured' })).toBe(false);
  });

  test('rolled-back healthy server still passes', () => {
    expect(isHealthyHealth(200, { ok: true, database: 'connected' })).toBe(true);
    expect(isHealthyHealth(200, { ok: true, database: true })).toBe(true);
  });

  test('junk and unproven bodies fail', () => {
    expect(isHealthyHealth(200, null)).toBe(false);
    expect(isHealthyHealth(200, 'ok')).toBe(false);
    expect(isHealthyHealth(200, { ok: true })).toBe(false);
    expect(isHealthyHealth(200, { ok: false, database: 'connected' })).toBe(false);
    expect(isHealthyHealth(502, { ok: true, database: 'connected' })).toBe(false);
  });
});

describe('client bundle health (blank-page SyntaxError guard)', () => {
  test('a valid entry bundle parses', () => {
    expect(isParseableBundle('const labels = host.split("."); render(labels);')).toBe(true);
  });

  test('a duplicate declaration bundle is unhealthy', () => {
    const bundle = 'const labels = host.split(".");\nconst labels = host.split(".");';
    expect(isParseableBundle(bundle)).toBe(false);
  });

  test('entry discovery picks the index script, not vendor chunks', () => {
    const html =
      '<script defer src="/static/js/lib-react.js"></script>' +
      '<script defer src="/static/js/vendors-node_modules_x.js"></script>' +
      '<script defer src="/static/js/index.js"></script>';
    expect(entryScriptUrls(html, 'http://127.0.0.1:5173')).toEqual([
      'http://127.0.0.1:5173/static/js/index.js',
    ]);
  });

  test('entry discovery accepts a hashed production index and refuses cross-origin', () => {
    const html =
      '<script src="https://cdn.example.com/index-abc.js"></script>' +
      '<script src="/assets/index-def123.js"></script>';
    expect(entryScriptUrls(html, 'http://127.0.0.1:5173')).toEqual([
      'http://127.0.0.1:5173/assets/index-def123.js',
    ]);
  });
});

describe('parseHealthDatabase', () => {
  test('server string states normalise to booleans', () => {
    expect(parseHealthDatabase('connected')).toBe(true);
    expect(parseHealthDatabase('unreachable')).toBe(false);
    expect(parseHealthDatabase('not-configured')).toBe(false);
  });

  test('boolean and unknown values keep their meaning', () => {
    expect(parseHealthDatabase(true)).toBe(true);
    expect(parseHealthDatabase(false)).toBe(false);
    expect(parseHealthDatabase(undefined)).toBeNull();
    expect(parseHealthDatabase('banana')).toBeNull();
  });
});

describe('remote probe/handshake against health shapes', () => {
  const entry = normalizeRemoteServerEntry({
    id: 'mac',
    name: 'Mac',
    origin: 'https://host.example.ts.net:8443',
    authMethod: 'ssh-key',
    transport: 'tailscale',
    ssh: { hostname: 'host.example.ts.net', username: 'user', port: 22 },
  });
  if (!entry) throw new Error('entry should parse');
  const respond = (status: number, body: unknown) => async () => ({
    status,
    json: async () => body,
  });

  test('current healthy body passes probe and handshake with database true', async () => {
    const body = { ok: true, database: 'connected' };
    expect(await probeRemoteServer(entry, { fetchFn: respond(200, body) })).toEqual({
      ok: true,
      status: 200,
      error: null,
      version: null,
      database: true,
    });
    expect(await handshakeRemoteServer(entry, { fetchFn: respond(200, body) })).toEqual({
      ok: true,
      status: 200,
      database: true,
      version: null,
      error: null,
    });
  });

  test('current unhealthy body (503/ok:false) fails probe and handshake', async () => {
    const body = { ok: false, database: 'unreachable' };
    const probe = await probeRemoteServer(entry, { fetchFn: respond(503, body) });
    expect(probe.ok).toBe(false);
    expect(probe.status).toBe(503);
    expect(probe.database).toBe(false);
    const handshake = await handshakeRemoteServer(entry, { fetchFn: respond(503, body) });
    expect(handshake.ok).toBe(false);
    expect(handshake.status).toBe(503);
    expect(handshake.database).toBe(false);
  });

  test('rolled-back body (200/ok:true, database unreachable) fails both', async () => {
    const body = { ok: true, database: 'unreachable' };
    const probe = await probeRemoteServer(entry, { fetchFn: respond(200, body) });
    expect(probe.ok).toBe(false);
    expect(probe.error).toContain('database');
    expect(probe.database).toBe(false);
    const handshake = await handshakeRemoteServer(entry, { fetchFn: respond(200, body) });
    expect(handshake.ok).toBe(false);
    expect(handshake.error).toContain('database');
    expect(handshake.database).toBe(false);
  });
});
