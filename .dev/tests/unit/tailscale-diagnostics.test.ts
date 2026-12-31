import { describe, expect, test } from 'bun:test';
import { keyExpiryState } from '../../../plugins/remote/functions/tailscale/key-expiry-state';
import { parseNetcheck } from '../../../plugins/remote/functions/tailscale/parse-netcheck';
import { parseTaildropWaiting } from '../../../plugins/remote/functions/tailscale/parse-taildrop-waiting';
import { parseWhois } from '../../../plugins/remote/functions/tailscale/parse-whois';

describe('netcheck', () => {
  test('parses report', () => {
    const r = parseNetcheck(
      'UDP: true\nIPv4: yes, 1.2.3.4\nIPv6: no\nMappingVariesByDestIP: false\nCaptivePortal: false\nNearest DERP: Frankfurt\nDERP latency:\n - fra: 12.3ms\n - waw: 20ms',
    );
    expect(r.udp).toBe(true);
    expect(r.ipv4).toBe(true);
    expect(r.ipv6).toBe(false);
    expect(r.nearestDerp).toBe('Frankfurt');
    expect(r.derpLatencyMs[0]!.region).toBe('fra');
  });
  test('key expiry', () => {
    expect(keyExpiryState(null).state).toBe('none');
    expect(keyExpiryState(new Date(Date.now() + 5 * 864e5).toISOString()).state).toBe('soon');
    expect(keyExpiryState(new Date(Date.now() - 864e5).toISOString()).state).toBe('expired');
  });
  test('whois + taildrop', () => {
    const w = parseWhois(
      JSON.stringify({
        Node: {
          Name: 'mac.tail.ts.net',
          Hostinfo: { OS: 'macOS' },
          Tags: ['tag:dev'],
          Addresses: ['100.1.1.1/32'],
        },
        UserProfile: { LoginName: 'a@b.c' },
      }),
    );
    expect(w.os).toBe('macOS');
    expect(w.user).toBe('a@b.c');
    expect(w.tags).toEqual(['tag:dev']);
    expect(parseTaildropWaiting('report.pdf (1234 bytes) from mac')).toEqual([
      { name: 'report.pdf', size: 1234, from: 'mac' },
    ]);
  });
});
