import { describe, expect, test } from 'bun:test';
import { parseTailscaleAccounts } from '../../../plugins/remote/functions/tailscale/parse-tailscale-accounts';
import { parseTailscaleLockStatus } from '../../../plugins/remote/functions/tailscale/parse-tailscale-lock-status';
import { parseTailscaleStatus } from '../../../plugins/remote/functions/tailscale/parse-tailscale-status';
import { routeApproval } from '../../../plugins/remote/functions/tailscale/route-approval';

describe('tailscale accounts/lock/route-approval (slice 4)', () => {
  test('switch --list table with current marker', () => {
    const accounts = parseTailscaleAccounts(
      'ID    Tailnet        Account\n1234  example.com    user@example.com\n*5678  other.ts.net   work@example.com\n',
    );
    expect(accounts).toHaveLength(2);
    expect(accounts[0]).toEqual({
      id: '1234',
      tailnet: 'example.com',
      account: 'user@example.com',
      current: false,
    });
    expect(accounts[1]?.current).toBe(true);
  });
  test('junk accounts output degrades to empty', () => {
    expect(parseTailscaleAccounts('')).toEqual([]);
    expect(parseTailscaleAccounts('error: not logged in')).toEqual([]);
  });
  test('lock status enabled / disabled / unknown', () => {
    expect(
      parseTailscaleLockStatus('Tailnet Lock is enabled. 2 trusted signing keys.').enabled,
    ).toBe(true);
    expect(
      parseTailscaleLockStatus('Tailnet Lock is enabled. 2 trusted signing keys.').trustedKeys,
    ).toBe(2);
    expect(parseTailscaleLockStatus('Tailnet Lock is not enabled.').enabled).toBe(false);
    expect(parseTailscaleLockStatus('unknown command').enabled).toBeNull();
    expect(parseTailscaleLockStatus('This node needs to be signed.').needsSignature).toBe(true);
  });
  test('route approval splits advertised by AllowedIPs', () => {
    expect(
      routeApproval(['10.0.0.0/24', '192.168.1.0/24'], ['100.64.0.1/32', '10.0.0.0/24']),
    ).toEqual({
      approvedRoutes: ['10.0.0.0/24'],
      pendingRoutes: ['192.168.1.0/24'],
    });
  });
  test('status parser carries approval state', () => {
    const parsed = parseTailscaleStatus({
      BackendState: 'Running',
      Self: { ID: 'n1', HostName: 'dockflow', AllowedIPs: ['100.64.0.1/32', '10.0.0.0/24'] },
      Prefs: { AdvertiseRoutes: ['10.0.0.0/24', '172.16.0.0/12'] },
    });
    expect(parsed.approvedRoutes).toEqual(['10.0.0.0/24']);
    expect(parsed.pendingRoutes).toEqual(['172.16.0.0/12']);
  });
});
