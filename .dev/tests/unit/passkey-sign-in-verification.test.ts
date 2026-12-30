import { describe, expect, test } from 'bun:test';
import { passkeySignInVerification } from '../../../packages/server/src/passkey-sign-in-verification';
import { resolvePasskeyConfig } from '../../../packages/server/src/resolve-passkey-config';
import { configFromProviders } from '../../scripts/config-from-providers';
import { parseAuthProviders } from '../../scripts/parse-auth-providers';

// The desktop deployment shape from the PLAN passkey rows: loopback server,
// one Tailscale Serve https origin trusted, config derived from it.
const desktopConfig = resolvePasskeyConfig(
  {},
  {
    publicUrl: 'http://127.0.0.1:5173',
    trustedOrigins: ['http://127.0.0.1:5173', 'https://desktop.example.ts.net:8443'],
  },
);
const desktop = {
  config: desktopConfig,
  currentOrigin: 'https://desktop.example.ts.net:8443',
  isSecureContext: true,
  hasPublicKeyCredential: true,
  enrolledPasskeyCount: 1,
  ceremony: null,
};

describe('passkey sign-in verification', () => {
  test('desktop preconditions met: ready, honestly live-unverified', () => {
    const verdict = passkeySignInVerification(desktop);
    expect(verdict.status).toBe('ready');
    expect(verdict.liveVerified).toBe(false);
    expect(verdict.checks.filter((check) => check.ok).map((check) => check.id)).toEqual([
      'server-configured',
      'origin-accepted',
      'secure-context',
      'webauthn-supported',
      'passkey-enrolled',
    ]);
    expect(verdict.checks.at(-1)).toEqual({
      id: 'ceremony',
      ok: false,
      detail: 'no sign-in ceremony has run yet (live-unverified)',
    });
    expect(verdict.nextStep).toContain('https://desktop.example.ts.net:8443');
    expect(verdict.nextStep).toContain('Windows Hello');
  });

  test('a real ceremony success is the only route to verified', () => {
    const verdict = passkeySignInVerification({
      ...desktop,
      ceremony: {
        outcome: 'success',
        credentialId: 'cred-123',
        at: '2026-12-29T22:00:00.000Z',
      },
    });
    expect(verdict.status).toBe('verified');
    expect(verdict.liveVerified).toBe(true);
    expect(verdict.checks.every((check) => check.ok)).toBe(true);

    // Success without the assertion facts proves nothing.
    const unproven = passkeySignInVerification({
      ...desktop,
      ceremony: { outcome: 'success' },
    });
    expect(unproven.status).toBe('failed');
    expect(unproven.liveVerified).toBe(false);
  });

  test('each blocked precondition is named with its fix', () => {
    const off = passkeySignInVerification({ ...desktop, config: undefined });
    expect(off.status).toBe('blocked');
    expect(off.nextStep).toContain('PASSKEY_RP_ID');

    const wrongOrigin = passkeySignInVerification({
      ...desktop,
      currentOrigin: 'http://127.0.0.1:5173',
      isSecureContext: false,
    });
    expect(wrongOrigin.status).toBe('blocked');
    expect(wrongOrigin.checks.filter((check) => !check.ok).map((check) => check.id)).toEqual([
      'origin-accepted',
      'secure-context',
      'ceremony',
    ]);
    expect(wrongOrigin.nextStep).toContain('https://desktop.example.ts.net:8443');

    const unenrolled = passkeySignInVerification({ ...desktop, enrolledPasskeyCount: 0 });
    expect(unenrolled.status).toBe('blocked');
    expect(unenrolled.nextStep).toContain('enrol first');

    const unsupported = passkeySignInVerification({
      ...desktop,
      hasPublicKeyCredential: false,
    });
    expect(unsupported.status).toBe('blocked');
    expect(unsupported.nextStep).toContain('WebAuthn');
  });

  test('cancelled and failed ceremonies report failed, never verified', () => {
    const cancelled = passkeySignInVerification({
      ...desktop,
      ceremony: { outcome: 'cancelled' },
    });
    expect(cancelled.status).toBe('failed');
    expect(cancelled.liveVerified).toBe(false);
    expect(cancelled.nextStep).toContain('retry sign-in');

    const failed = passkeySignInVerification({
      ...desktop,
      ceremony: { outcome: 'failed', message: 'assertion rejected' },
    });
    expect(failed.status).toBe('failed');
    expect(failed.checks.at(-1)?.detail).toContain('assertion rejected');
  });

  test('harness parses the live authProviders envelope into a config', () => {
    const providers = parseAuthProviders({
      result: {
        data: {
          github: false,
          passkey: true,
          passkeyOrigins: ['https://desktop.example.ts.net:8443'],
        },
      },
    });
    expect(providers).toEqual({
      passkey: true,
      passkeyOrigins: ['https://desktop.example.ts.net:8443'],
    });
    expect(configFromProviders(providers)).toEqual({
      rpId: 'desktop.example.ts.net',
      origins: ['https://desktop.example.ts.net:8443'],
      source: 'derived',
    });
    expect(configFromProviders({ passkey: false, passkeyOrigins: [] })).toBeUndefined();
    expect(() => parseAuthProviders({ result: { data: {} } })).toThrow('no passkey flag');
  });
});
