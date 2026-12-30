import { describe, expect, test } from 'bun:test';
import { passkeyCeremonyOutcome } from '../../../packages/client/src/lib/auth-form/passkey-ceremony-outcome';
import { passkeyDeleteWarning } from '../../../packages/client/src/lib/auth-form/passkey-delete-warning';
import { passkeyEnrolReadiness } from '../../../packages/client/src/lib/auth-form/passkey-enrol-readiness';

describe('passkey ceremony outcome', () => {
  test('cancelled enrol returns silently to the form', () => {
    expect(passkeyCeremonyOutcome({ code: 'NotAllowedError', status: 400 }, 'enrol')).toEqual({
      kind: 'cancelled',
    });
    expect(passkeyCeremonyOutcome({ message: 'The operation was aborted' }, 'enrol')).toEqual({
      kind: 'cancelled',
    });
  });

  test('cancelled sign-in returns silently to the form', () => {
    expect(passkeyCeremonyOutcome({ status: 400 }, 'sign-in')).toEqual({
      kind: 'cancelled',
    });
  });

  test('duplicate credential explains itself', () => {
    expect(passkeyCeremonyOutcome({ message: 'Credential already registered' }, 'enrol')).toEqual({
      kind: 'failed',
      message: 'That passkey is already registered on this account.',
      messageKey: 'alreadyRegistered',
    });
    // Better Auth's client code for the same state.
    expect(
      passkeyCeremonyOutcome({ code: 'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED' }, 'enrol'),
    ).toMatchObject({ kind: 'failed', messageKey: 'alreadyRegistered' });
  });

  test('server rejection gives honest retry copy per action', () => {
    expect(passkeyCeremonyOutcome({ status: 500 }, 'enrol')).toEqual({
      kind: 'failed',
      message: 'Passkey was not added. Try again, or use a different authenticator.',
      messageKey: 'enrolFailed',
    });
    expect(passkeyCeremonyOutcome({ status: 500 }, 'sign-in')).toEqual({
      kind: 'failed',
      message: 'Passkey sign-in was not accepted. Try again or use email.',
      messageKey: 'signInFailed',
    });
  });

  test('unregistered credential names the email-then-enrol route', () => {
    expect(passkeyCeremonyOutcome({ code: 'PASSKEY_NOT_FOUND', status: 401 }, 'sign-in')).toEqual({
      kind: 'failed',
      message:
        'That passkey is not registered on this server. Sign in with email, then add it in Sign-in security.',
      messageKey: 'notRegistered',
    });
  });

  test('expired challenge says to retry the ceremony', () => {
    expect(
      passkeyCeremonyOutcome({ code: 'CHALLENGE_NOT_FOUND', status: 400 }, 'sign-in'),
    ).toMatchObject({ kind: 'failed', messageKey: 'challengeExpired' });
  });

  test('rate limit names the wait', () => {
    expect(passkeyCeremonyOutcome({ status: 429 }, 'sign-in')).toEqual({
      kind: 'failed',
      message: 'Too many attempts. Wait a minute, then try again.',
      messageKey: 'rateLimited',
    });
  });
});

describe('passkey delete warning', () => {
  test('last passkey confirm names the remaining fallback', () => {
    expect(passkeyDeleteWarning({ passkeyCount: 1, twoFactorEnabled: false })).toBe(
      'Delete your only passkey? Email and password still sign you in.',
    );
    expect(passkeyDeleteWarning({ passkeyCount: 1, twoFactorEnabled: true })).toBe(
      'Delete your only passkey? Email, password and your authenticator code still sign you in.',
    );
    expect(passkeyDeleteWarning({ passkeyCount: 3, twoFactorEnabled: false })).toBe(
      'Delete this passkey?',
    );
  });
});

describe('passkey enrol readiness', () => {
  const ready = {
    configLoaded: true,
    serverConfigured: true,
    ceremonyOrigins: ['https://desktop.example.ts.net:8443'],
    currentOrigin: 'https://desktop.example.ts.net:8443',
    isSecureContext: true,
    hasPublicKeyCredential: true,
  };

  test('desktop origin with server config enrols', () => {
    expect(passkeyEnrolReadiness(ready)).toEqual({ kind: 'ready' });
  });

  test('loading config says it is checking', () => {
    expect(passkeyEnrolReadiness({ ...ready, configLoaded: false })).toEqual({
      kind: 'checking',
      message: 'Checking passkey availability…',
    });
  });

  test('unconfigured server names the env and the derivation route', () => {
    const result = passkeyEnrolReadiness({
      ...ready,
      serverConfigured: false,
      ceremonyOrigins: [],
    });
    expect(result.kind).toBe('server-off');
    if (result.kind !== 'ready') expect(result.message).toContain('PASSKEY_RP_ID');
  });

  test('insecure page names the https route and current origin', () => {
    const result = passkeyEnrolReadiness({
      ...ready,
      currentOrigin: 'http://192.168.1.10:5173',
      isSecureContext: false,
    });
    expect(result.kind).toBe('insecure');
    if (result.kind !== 'ready') expect(result.message).toContain('http://192.168.1.10:5173');
  });

  test('unsupported browser names browsers that enrol', () => {
    const result = passkeyEnrolReadiness({ ...ready, hasPublicKeyCredential: false });
    expect(result.kind).toBe('unsupported');
    if (result.kind !== 'ready') expect(result.message).toContain('Chrome');
  });

  test('origin mismatch names the enrolment address and this page', () => {
    const result = passkeyEnrolReadiness({ ...ready, currentOrigin: 'https://other.example:8443' });
    expect(result.kind).toBe('origin-mismatch');
    if (result.kind !== 'ready') {
      expect(result.message).toContain('https://desktop.example.ts.net:8443');
      expect(result.message).toContain('https://other.example:8443');
    }
  });
});
