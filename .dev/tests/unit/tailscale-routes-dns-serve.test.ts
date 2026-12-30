import { describe, expect, test } from 'bun:test';
import { parseCidrRouteList } from '../../../plugins/remote/functions/tailscale/parse-cidr-route-list';
import { parseDnsStatus } from '../../../plugins/remote/functions/tailscale/parse-dns-status';
import { parseServeStatus } from '../../../plugins/remote/functions/tailscale/parse-serve-status';
import { validateCidrRoute } from '../../../plugins/remote/functions/tailscale/validate-cidr-route';

describe('validateCidrRoute', () => {
  test('accepts v4/v6 CIDRs', () => {
    expect(validateCidrRoute('192.168.1.0/24')).toBe('192.168.1.0/24');
    expect(validateCidrRoute('0.0.0.0/0')).toBe('0.0.0.0/0');
    expect(validateCidrRoute('fd7a:115c:a1e0::/48')).toBe('fd7a:115c:a1e0::/48');
  });
  test('rejects junk', () => {
    for (const bad of [
      '192.168.1.0',
      '192.168.1.0/33',
      '999.1.1.0/24',
      'a/b',
      '::/129',
      '1::2::3/64',
      '',
    ]) {
      expect(validateCidrRoute(bad)).toBeNull();
    }
  });
  test('list dedupes, any bad entry fails whole list', () => {
    expect(parseCidrRouteList('10.0.0.0/8, 10.0.0.0/8 172.16.0.0/12')).toEqual([
      '10.0.0.0/8',
      '172.16.0.0/12',
    ]);
    expect(parseCidrRouteList('10.0.0.0/8 nope')).toBeNull();
    expect(parseCidrRouteList('')).toEqual([]);
  });
});

describe('parseDnsStatus', () => {
  test('magicdns + resolvers + split', () => {
    const parsed = parseDnsStatus(
      [
        'MagicDNS: enabled',
        'Resolvers:',
        '  100.100.100.100',
        '  8.8.8.8',
        'Split DNS:',
        '  corp.example -> 10.0.0.53, 10.0.0.54',
      ].join('\n'),
    );
    expect(parsed.magicDns).toBe(true);
    expect(parsed.resolvers).toEqual(['100.100.100.100', '8.8.8.8']);
    expect(parsed.splitDns).toEqual([
      { domain: 'corp.example', resolvers: ['10.0.0.53', '10.0.0.54'] },
    ]);
  });
  test('junk degrades', () => {
    const parsed = parseDnsStatus('no dns here');
    expect(parsed.magicDns).toBeNull();
    expect(parsed.resolvers).toEqual([]);
  });
});

describe('parseServeStatus mappings', () => {
  test('web handlers + funnel flag', () => {
    const parsed = parseServeStatus({
      TCP: { '443': { HTTPS: true }, '8443': { HTTPS: true } },
      Web: {
        'node.tail.ts.net:443': { Handlers: { '/': { Proxy: 'http://127.0.0.1:5173' } } },
        'node.tail.ts.net:8443': { Handlers: { '/api': { Proxy: 'http://127.0.0.1:3001' } } },
      },
      AllowFunnel: { 'node.tail.ts.net:8443': true },
    });
    expect(parsed.serve).toBe(true);
    expect(parsed.funnel).toBe(true);
    expect(parsed.mappings).toEqual([
      {
        hostPort: 'node.tail.ts.net:443',
        httpsPort: 443,
        path: '/',
        target: 'http://127.0.0.1:5173',
        funnel: false,
      },
      {
        hostPort: 'node.tail.ts.net:8443',
        httpsPort: 8443,
        path: '/api',
        target: 'http://127.0.0.1:3001',
        funnel: true,
      },
    ]);
  });
  test('empty config', () => {
    expect(parseServeStatus({})).toEqual({ serve: false, funnel: false, mappings: [] });
  });
});
