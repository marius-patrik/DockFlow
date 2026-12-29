import { describe, expect, test } from 'bun:test';
import {
  EMPTY_TAILSCALE_STATUS,
  type TailscalePeer,
  type TailscaleStatus,
} from '../../../packages/client/src/lib/tailscale-types';
import {
  remoteLoginServeVerification,
} from '../../../packages/client/src/lib/tailscale/remote-login-serve-verification';

const self: TailscalePeer = {
  id: 'node-1',
  hostname: 'dockflow',
  dnsName: 'dockflow.example.ts.net',
  os: 'linux',
  ips: ['100.64.0.1'],
  online: true,
  active: true,
  exitNode: false,
  exitNodeOption: false,
  relay: '',
  lastSeen: null,
  keyExpiry: null,
  tags: [],
  rxBytes: 0,
  txBytes: 0,
  curAddr: '',
  lastHandshake: null,
  allowedIps: [],
  shareeNode: false,
  connection: 'idle',
};

/** A status that proves login + tailnet-only serve of the client. */
function verifiedStatus(overrides: Partial<TailscaleStatus> = {}): TailscaleStatus {
  return {
    ...EMPTY_TAILSCALE_STATUS,
    available: true,
    mode: 'managed',
    daemonRunning: true,
    backendState: 'Running',
    loggedIn: true,
    self,
    shareUrl: 'https://dockflow.example.ts.net',
    serveEnabled: true,
    serveMappings: [
      {
        hostPort: 'dockflow.example.ts.net:443',
        httpsPort: 443,
        path: '/',
        target: 'http://127.0.0.1:5173',
        funnel: false,
      },
    ],
    ...overrides,
  };
}

function stepState(status: TailscaleStatus, id: string): string | undefined {
  return remoteLoginServeVerification(status).steps.find((step) => step.id === id)?.state;
}

describe('remoteLoginServeVerification (PLAN row 28)', () => {
  test('all steps pass only for a Running login serving the client tailnet-only', () => {
    const verdict = remoteLoginServeVerification(verifiedStatus());
    expect(verdict.overall).toBe('verified');
    expect(verdict.steps.every((step) => step.state === 'pass')).toBe(true);
    expect(verdict.steps.map((step) => step.id)).toEqual([
      'installed',
      'daemon',
      'loggedIn',
      'serve',
      'shareUrl',
      'tailnetOnly',
      'health',
    ]);
  });

  test('maintainer sign-in still needed is pending, never verified', () => {
    const verdict = remoteLoginServeVerification(
      verifiedStatus({
        backendState: 'NeedsLogin',
        loggedIn: false,
        needsLogin: true,
        authUrl: 'https://login.tailscale.com/a/example',
        shareUrl: null,
        serveEnabled: false,
        serveMappings: [],
      }),
    );
    expect(verdict.overall).toBe('pending');
    const needsLogin = verifiedStatus({ backendState: 'NeedsLogin', loggedIn: false });
    expect(stepState(needsLogin, 'loggedIn')).toBe('pending');
  });

  test('backend Starting is not yet a usable login', () => {
    const status = verifiedStatus({ backendState: 'Starting' });
    expect(stepState(status, 'loggedIn')).toBe('pending');
    expect(remoteLoginServeVerification(status).overall).toBe('pending');
  });

  test('serve pointing at the wrong port is blocked, not pending', () => {
    const status = verifiedStatus({
      serveMappings: [
        {
          hostPort: 'dockflow.example.ts.net:443',
          httpsPort: 443,
          path: '/',
          target: 'http://127.0.0.1:3000',
          funnel: false,
        },
      ],
    });
    expect(stepState(status, 'serve')).toBe('fail');
    expect(remoteLoginServeVerification(status).overall).toBe('blocked');
  });

  test('funnel exposure fails tailnet-only even with a correct mapping', () => {
    const status = verifiedStatus({ funnelEnabled: true });
    expect(stepState(status, 'tailnetOnly')).toBe('fail');
    expect(remoteLoginServeVerification(status).overall).toBe('blocked');
  });

  test('share URL for another node or plain http is blocked', () => {
    const otherNode = verifiedStatus({ shareUrl: 'https://other.example.ts.net' });
    expect(stepState(otherNode, 'shareUrl')).toBe('fail');
    expect(
      stepState(verifiedStatus({ shareUrl: 'http://dockflow.example.ts.net' }), 'shareUrl'),
    ).toBe('fail');
    expect(stepState(verifiedStatus({ shareUrl: null }), 'shareUrl')).toBe('pending');
  });

  test('health warnings and an expired key block verification', () => {
    expect(stepState(verifiedStatus({ health: ['dns broken'] }), 'health')).toBe('fail');
    expect(stepState(verifiedStatus({ keyExpiryState: 'expired' }), 'health')).toBe('fail');
    expect(remoteLoginServeVerification(EMPTY_TAILSCALE_STATUS).overall).toBe('pending');
  });
});
