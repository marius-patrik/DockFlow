import { describe, expect, test } from 'bun:test';
import { parseBugReport } from '../../../plugins/remote/functions/tailscale/parse-bug-report';
import { parseTailscaleStatus } from '../../../plugins/remote/functions/tailscale/parse-tailscale-status';

describe('tailscale health + peer detail (slice 5)', () => {
  test('health warnings and cert domains parse, junk filtered', () => {
    const s = parseTailscaleStatus({
      BackendState: 'Running',
      Health: ['DNS unavailable', '', 42],
      CertDomains: ['node.tailnet.ts.net'],
    });
    expect(s.health).toEqual(['DNS unavailable']);
    expect(s.certDomains).toEqual(['node.tailnet.ts.net']);
  });

  test('peer connection: direct / relay / idle / offline', () => {
    const s = parseTailscaleStatus({
      BackendState: 'Running',
      Peer: {
        a: {
          ID: 'a',
          HostName: 'a',
          Online: true,
          Active: true,
          CurAddr: '1.2.3.4:41641',
          RxBytes: 10,
          TxBytes: 20,
          AllowedIPs: ['100.0.0.1/32'],
          Tags: ['tag:server'],
        },
        b: { ID: 'b', HostName: 'b', Online: true, Active: true, Relay: 'fra', ShareeNode: true },
        c: { ID: 'c', HostName: 'c', Online: true, Active: false },
        d: {
          ID: 'd',
          HostName: 'd',
          Online: false,
          LastSeen: '2026-12-27T10:00:00Z',
          LastHandshake: '0001-01-01T00:00:00Z',
        },
      },
    });
    const byId = Object.fromEntries(s.peers.map((p) => [p.id, p]));
    expect(byId.a!.connection).toBe('direct');
    expect(byId.a!.curAddr).toBe('1.2.3.4:41641');
    expect(byId.a!.allowedIps).toEqual(['100.0.0.1/32']);
    expect(byId.b!.connection).toBe('relay');
    expect(byId.b!.shareeNode).toBe(true);
    expect(byId.c!.connection).toBe('idle');
    expect(byId.d!.connection).toBe('offline');
    expect(byId.d!.lastHandshake).toBeNull();
  });

  test('bug report id/url parse, junk safe', () => {
    expect(parseBugReport('BUG-abc123-def\nsee https://example.com/x')).toEqual({
      id: 'BUG-abc123-def',
      url: 'https://example.com/x',
    });
    expect(parseBugReport('nothing')).toEqual({ id: null, url: null });
  });
});
