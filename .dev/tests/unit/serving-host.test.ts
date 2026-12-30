import { describe, expect, test } from 'bun:test';
import { deriveTailnetProxy } from '../../scripts/derive-tailnet-proxy';
import { isLocalHost } from '../../scripts/is-local-host';
import { parseSeedE2eArgs } from '../../scripts/parse-seed-e2e-args';
import { probeCurlArgs } from '../../scripts/probe-curl-args';

describe('deriveTailnetProxy', () => {
  test('explicit DOCKFLOW_TAILNET_PROXY wins and gains a scheme', () => {
    expect(
      deriveTailnetProxy({
        DOCKFLOW_TAILNET_PROXY: 'proxy.example:3130',
        HTTPS_PROXY: 'http://egress.example:8080',
      }),
    ).toBe('http://proxy.example:3130');
    expect(deriveTailnetProxy({ DOCKFLOW_TAILNET_PROXY: 'http://proxy.example:9999/' })).toBe(
      'http://proxy.example:9999',
    );
  });

  test('HTTPS_PROXY host is reused on port 3130', () => {
    expect(deriveTailnetProxy({ HTTPS_PROXY: 'http://egress.example:8080' })).toBe(
      'http://egress.example:3130',
    );
    expect(deriveTailnetProxy({ https_proxy: 'egress.example:3128' })).toBe(
      'http://egress.example:3130',
    );
  });

  test('no route in env returns null; a malformed explicit proxy throws', () => {
    expect(deriveTailnetProxy({})).toBeNull();
    expect(() => deriveTailnetProxy({ DOCKFLOW_TAILNET_PROXY: 'http://' })).toThrow(
      'DOCKFLOW_TAILNET_PROXY',
    );
  });

  test('probe curls through the proxy', () => {
    expect(
      probeCurlArgs('http://egress.example:3130', 'https://host.example:8443/api/health'),
    ).toEqual([
      '-fsS',
      '--max-time',
      '10',
      '-x',
      'http://egress.example:3130',
      'https://host.example:8443/api/health',
    ]);
  });
});

describe('parseSeedE2eArgs', () => {
  const local = { DATABASE_URL: 'postgres://dockflow@127.0.0.1:55432/dockflow' };

  test('localhost target seeds with --apply', () => {
    expect(parseSeedE2eArgs(['--apply'], local)).toEqual({
      apply: true,
      confirmLiveHost: false,
      live: false,
      hosts: ['127.0.0.1', '127.0.0.1'],
    });
  });

  test('seeding without --apply refuses', () => {
    expect(() => parseSeedE2eArgs([], local)).toThrow('--apply');
    expect(() => parseSeedE2eArgs(['--confirm-live-host'], local)).toThrow('--apply');
  });

  test('unknown flags refuse', () => {
    expect(() => parseSeedE2eArgs(['--apply', '--force'], local)).toThrow('unknown flag --force');
  });

  test('non-localhost target needs --confirm-live-host', () => {
    const live = { ...local, DOCKFLOW_URL: 'https://host.example:8443' };
    expect(() => parseSeedE2eArgs(['--apply'], live)).toThrow('--confirm-live-host');
    expect(parseSeedE2eArgs(['--apply', '--confirm-live-host'], live).live).toBe(true);
  });

  test('non-localhost database alone counts as live', () => {
    const liveDb = { DATABASE_URL: 'postgres://dockflow@db.example:5432/dockflow' };
    expect(() => parseSeedE2eArgs(['--apply'], liveDb)).toThrow('--confirm-live-host');
    expect(parseSeedE2eArgs(['--confirm-live-host', '--apply'], liveDb).hosts).toEqual([
      '127.0.0.1',
      'db.example',
    ]);
  });

  test('local host classification', () => {
    expect(isLocalHost('localhost')).toBe(true);
    expect(isLocalHost('app.localhost')).toBe(true);
    expect(isLocalHost('127.0.0.2')).toBe(true);
    expect(isLocalHost('[::1]')).toBe(true);
    expect(isLocalHost('host.example')).toBe(false);
  });
});
