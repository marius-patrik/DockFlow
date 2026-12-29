import { describe, expect, test } from 'bun:test';
import {
  type PasskeyEnrolFacts,
  passkeyEnrolReadiness,
} from '../../../packages/client/src/lib/auth-form/passkey-enrol-readiness';

const desktop: PasskeyEnrolFacts = {
  configLoaded: true,
  serverConfigured: true,
  ceremonyOrigins: ['https://desktop.example.ts.net:8443'],
  currentOrigin: 'https://desktop.example.ts.net:8443',
  isSecureContext: true,
  hasPublicKeyCredential: true,
};

describe('passkey enrolment readiness (PLAN 62)', () => {
  test('desktop origin matching the ceremony origin is ready to enrol', () => {
    expect(passkeyEnrolReadiness(desktop)).toEqual({ kind: 'ready' });
    expect(
      passkeyEnrolReadiness({
        ...desktop,
        ceremonyOrigins: ['https://desktop.example.ts.net:8443/'],
      }),
    ).toEqual({ kind: 'ready' });
  });

  test('each unready state names what to fix', () => {
    expect(passkeyEnrolReadiness({ ...desktop, configLoaded: false }).kind).toBe('checking');
    expect(passkeyEnrolReadiness({ ...desktop, serverConfigured: false }).kind).toBe('server-off');
    const insecure = passkeyEnrolReadiness({ ...desktop, isSecureContext: false });
    expect(insecure.kind).toBe('insecure');
    expect(insecure.kind !== 'ready' && insecure.message).toContain('over https');
    expect(passkeyEnrolReadiness({ ...desktop, hasPublicKeyCredential: false }).kind).toBe(
      'unsupported',
    );
    const mismatch = passkeyEnrolReadiness({
      ...desktop,
      currentOrigin: 'http://127.0.0.1:5173',
    });
    expect(mismatch.kind).toBe('origin-mismatch');
    expect(mismatch.kind !== 'ready' && mismatch.message).toContain(
      'enrol from https://desktop.example.ts.net:8443',
    );
  });

  test('configured server with no ceremony origins fails closed as server-off', () => {
    const result = passkeyEnrolReadiness({ ...desktop, ceremonyOrigins: [] });
    expect(result.kind).toBe('server-off');
    expect(result.kind !== 'ready' && result.message).toContain('not configured on this server');
  });
});
