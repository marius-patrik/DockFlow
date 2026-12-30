import { describe, expect, test } from 'bun:test';
import { passkeySignInDiagnostic } from '../../../packages/client/src/lib/auth-form/passkey-sign-in-diagnostic';

const ready = {
  configLoaded: true,
  serverConfigured: true,
  ceremonyOrigins: ['https://desktop.example.ts.net:8443'],
  currentOrigin: 'https://desktop.example.ts.net:8443',
  isSecureContext: true,
  hasPublicKeyCredential: true,
};

describe('passkey sign-in diagnostic', () => {
  test('ceremony-ready page shows the button and no diagnostic', () => {
    expect(passkeySignInDiagnostic(ready)).toBeNull();
  });

  test('other origin names the address passkey sign-in works at', () => {
    expect(passkeySignInDiagnostic({ ...ready, currentOrigin: 'http://127.0.0.1:5173' })).toEqual({
      kind: 'origin-mismatch',
      origins: ['https://desktop.example.ts.net:8443'],
    });
  });

  test('trailing-slash ceremony origin still matches this page', () => {
    expect(
      passkeySignInDiagnostic({
        ...ready,
        ceremonyOrigins: ['https://desktop.example.ts.net:8443/'],
      }),
    ).toBeNull();
  });

  test('matching origin in a browser without WebAuthn says unsupported', () => {
    expect(passkeySignInDiagnostic({ ...ready, hasPublicKeyCredential: false })).toEqual({
      kind: 'unsupported',
    });
    expect(passkeySignInDiagnostic({ ...ready, isSecureContext: false })).toEqual({
      kind: 'unsupported',
    });
  });

  test('loading or unconfigured server stays silent on the sign-in form', () => {
    expect(passkeySignInDiagnostic({ ...ready, configLoaded: false })).toBeNull();
    expect(
      passkeySignInDiagnostic({ ...ready, serverConfigured: false, ceremonyOrigins: [] }),
    ).toBeNull();
  });
});
