import { describe, expect, test } from 'bun:test';
import { remoteLoginServeVerification } from '../../../plugins/remote/functions/tailscale/remote-login-serve-verification';
import {
  EMPTY_TAILSCALE_STATUS,
  type TailscalePeer,
  type TailscaleStatus,
} from '../../../plugins/remote/functions/tailscale-types';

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

describe('remoteLoginServeVerification (PLAN row 26)', () => {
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

  test('a client mapping for another host or port proves nothing about this node', () => {
    const otherHost = verifiedStatus({
      serveMappings: [
        {
          hostPort: 'other.example.ts.net:443',
          httpsPort: 443,
          path: '/',
          target: 'http://127.0.0.1:5173',
          funnel: false,
        },
      ],
    });
    expect(stepState(otherHost, 'serve')).toBe('fail');
    expect(remoteLoginServeVerification(otherHost).overall).toBe('blocked');
    const otherPort = verifiedStatus({
      serveMappings: [
        {
          hostPort: 'dockflow.example.ts.net:8443',
          httpsPort: 8443,
          path: '/',
          target: 'http://127.0.0.1:5173',
          funnel: false,
        },
      ],
    });
    expect(stepState(otherPort, 'serve')).toBe('fail');
    // The same mapping verifies when the share URL points at its port,
    // and host matching ignores case and a trailing dot.
    const matchingPort = verifiedStatus({
      self: { ...self, dnsName: 'Dockflow.Example.TS.Net.' },
      shareUrl: 'https://dockflow.example.ts.net:8443',
      serveMappings: otherPort.serveMappings,
    });
    expect(remoteLoginServeVerification(matchingPort).overall).toBe('verified');
  });

  test('share URL without a self node, with credentials or a path is blocked', () => {
    expect(stepState(verifiedStatus({ self: null }), 'shareUrl')).toBe('fail');
    expect(stepState(verifiedStatus({ self: null }), 'loggedIn')).toBe('pending');
    expect(
      stepState(verifiedStatus({ shareUrl: 'https://user@dockflow.example.ts.net' }), 'shareUrl'),
    ).toBe('fail');
    expect(
      stepState(verifiedStatus({ shareUrl: 'https://dockflow.example.ts.net/app' }), 'shareUrl'),
    ).toBe('fail');
    expect(
      stepState(verifiedStatus({ shareUrl: 'https://dockflow.example.ts.net/?x=1' }), 'shareUrl'),
    ).toBe('fail');
  });

  test('a login claim missing any live link is pending, never verified', () => {
    const cases: Partial<TailscaleStatus>[] = [
      { available: false },
      { daemonRunning: false },
      { mode: 'none' },
      { authUrl: 'https://login.tailscale.com/a/example' },
      { self: { ...self, online: false } },
    ];
    for (const overrides of cases) {
      const status = verifiedStatus(overrides);
      expect(stepState(status, 'loggedIn')).toBe('pending');
      expect(remoteLoginServeVerification(status).overall).toBe('pending');
    }
    // The unmodified status still verifies: each case above is the
    // single broken link, not a fixture that never passes.
    expect(remoteLoginServeVerification(verifiedStatus()).overall).toBe('verified');
  });

  test('a serve endpoint naming two ports, or also mapping / elsewhere, is blocked', () => {
    const portDisagreement = verifiedStatus({
      serveMappings: [
        {
          hostPort: 'dockflow.example.ts.net:8443',
          httpsPort: 443,
          path: '/',
          target: 'http://127.0.0.1:5173',
          funnel: false,
        },
      ],
    });
    expect(stepState(portDisagreement, 'serve')).toBe('fail');
    expect(remoteLoginServeVerification(portDisagreement).overall).toBe('blocked');

    const conflictingRoot = verifiedStatus({
      serveMappings: [
        ...verifiedStatus().serveMappings,
        {
          hostPort: 'Dockflow.Example.TS.Net.:443',
          httpsPort: 443,
          path: '/',
          target: 'http://127.0.0.1:3000',
          funnel: false,
        },
      ],
    });
    expect(stepState(conflictingRoot, 'serve')).toBe('fail');
    expect(remoteLoginServeVerification(conflictingRoot).overall).toBe('blocked');

    // A second root mapping on a different port serving another app
    // is legitimate and still verifies on the share-URL port.
    const otherPortApp = verifiedStatus({
      serveMappings: [
        ...verifiedStatus().serveMappings,
        {
          hostPort: 'dockflow.example.ts.net:8443',
          httpsPort: 8443,
          path: '/',
          target: 'http://127.0.0.1:3000',
          funnel: false,
        },
      ],
    });
    expect(remoteLoginServeVerification(otherPortApp).overall).toBe('verified');
  });
});
