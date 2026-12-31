import { describe, expect, test } from 'bun:test';
import { isTailscaleVersionOutput } from '../../../plugins/remote/functions/tailscale/is-tailscale-version-output';
import { parseServeStatus } from '../../../plugins/remote/functions/tailscale/parse-serve-status';
import { parseTailscaleStatus } from '../../../plugins/remote/functions/tailscale/parse-tailscale-status';
import { tailscaleShareUrl } from '../../../plugins/remote/functions/tailscale/tailscale-share-url';

const status = {
  BackendState: 'Running',
  AuthURL: '',
  CurrentTailnet: { Name: 'example.ts.net', MagicDNSSuffix: 'tail1234.ts.net' },
  Self: {
    ID: 'self1',
    HostName: 'dockflow',
    DNSName: 'dockflow.tail1234.ts.net.',
    OS: 'linux',
    TailscaleIPs: ['100.64.0.1', 'fd7a::1'],
    Online: true,
    KeyExpiry: '2027-01-01T00:00:00Z',
  },
  Peer: {
    a: {
      ID: 'peer1',
      HostName: 'mac',
      DNSName: 'mac.tail1234.ts.net.',
      OS: 'macOS',
      TailscaleIPs: ['100.64.0.2'],
      Online: true,
      ExitNodeOption: true,
      Relay: 'fra',
      LastSeen: '0001-01-01T00:00:00Z',
      Tags: ['tag:dev'],
    },
    b: { ID: 'peer2', HostName: 'phone', DNSName: 'phone.tail1234.ts.net.', Online: false },
  },
  Prefs: { RouteAll: true, CorpDNS: true, ShieldsUp: false, AdvertiseRoutes: ['10.0.0.0/24'] },
};

describe('parseTailscaleStatus', () => {
  test('running node with peers', () => {
    const parsed = parseTailscaleStatus(status);
    expect(parsed.loggedIn).toBe(true);
    expect(parsed.self?.dnsName).toBe('dockflow.tail1234.ts.net');
    expect(parsed.peers.map((p) => p.hostname)).toEqual(['mac', 'phone']);
    expect(parsed.peers[0]?.exitNodeOption).toBe(true);
    expect(parsed.peers[0]?.lastSeen).toBeNull();
    expect(parsed.acceptRoutes).toBe(true);
    expect(parsed.advertisedRoutes).toEqual(['10.0.0.0/24']);
    expect(parsed.keyExpiry).toBe('2027-01-01T00:00:00Z');
    expect(tailscaleShareUrl(parsed.self)).toBe('https://dockflow.tail1234.ts.net');
    expect(tailscaleShareUrl(parsed.self, 8443)).toBe('https://dockflow.tail1234.ts.net:8443');
  });
  test('needs login carries auth url', () => {
    const parsed = parseTailscaleStatus({
      BackendState: 'NeedsLogin',
      AuthURL: 'https://login.tailscale.com/a/abc',
    });
    expect(parsed.needsLogin).toBe(true);
    expect(parsed.authUrl).toContain('login.tailscale.com');
  });
  test('junk degrades, never throws', () => {
    expect(parseTailscaleStatus(null).backendState).toBe('NoState');
    expect(parseTailscaleStatus('nope').peers).toEqual([]);
    expect(parseTailscaleStatus({ Peer: { x: 42 } }).peers[0]?.hostname).toBe('');
  });
  test('serve/funnel flags', () => {
    expect(parseServeStatus({})).toEqual({ serve: false, funnel: false, mappings: [] });
    expect(
      parseServeStatus({
        TCP: { '443': { HTTPS: true } },
        AllowFunnel: { 'node.ts.net:443': true },
      }),
    ).toEqual({ serve: true, funnel: true, mappings: [] });
  });
  test('version output identifies the real Tailscale client', () => {
    expect(isTailscaleVersionOutput('1.78.1\n  tailscale commit: abc\n')).toBe(true);
    expect(isTailscaleVersionOutput('1.80.0-dev20250101')).toBe(true);
    expect(isTailscaleVersionOutput('error: unrecognized subcommand')).toBe(false);
    expect(isTailscaleVersionOutput('')).toBe(false);
  });
});
