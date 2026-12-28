import { describe, expect, test } from 'bun:test';
import { passkeyCeremonyOutcome } from '../../src/lib/auth-form/passkey-ceremony-outcome';
import { passkeyDeleteWarning } from '../../src/lib/auth-form/passkey-delete-warning';

describe('passkey ceremony outcome', () => {
  test('cancelled enrol returns silently to the form', () => {
    expect(
      passkeyCeremonyOutcome({ code: 'NotAllowedError', status: 400 }, 'enrol'),
    ).toEqual({ kind: 'cancelled' });
    expect(
      passkeyCeremonyOutcome({ message: 'The operation was aborted' }, 'enrol'),
    ).toEqual({ kind: 'cancelled' });
  });

  test('cancelled sign-in returns silently to the form', () => {
    expect(passkeyCeremonyOutcome({ status: 400 }, 'sign-in')).toEqual({
      kind: 'cancelled',
    });
  });

  test('duplicate credential explains itself', () => {
    expect(
      passkeyCeremonyOutcome({ message: 'Credential already registered' }, 'enrol'),
    ).toEqual({
      kind: 'failed',
      message: 'That passkey is already registered on this account.',
    });
  });

  test('server rejection gives honest retry copy per action', () => {
    expect(passkeyCeremonyOutcome({ status: 500 }, 'enrol')).toEqual({
      kind: 'failed',
      message: 'Passkey was not added. Try again, or use a different authenticator.',
    });
    expect(passkeyCeremonyOutcome({ status: 500 }, 'sign-in')).toEqual({
      kind: 'failed',
      message: 'Passkey sign-in was not accepted. Try again or use email.',
    });
  });

  test('rate limit names the wait', () => {
    expect(passkeyCeremonyOutcome({ status: 429 }, 'sign-in')).toEqual({
      kind: 'failed',
      message: 'Too many attempts. Wait a minute, then try again.',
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
