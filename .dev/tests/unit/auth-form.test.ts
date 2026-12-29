import { describe, expect, test } from 'bun:test';
import { authErrorMessage } from '../../../packages/client/src/lib/auth-form/auth-error-message';
import { estimatePasswordStrength } from '../../../packages/client/src/lib/auth-form/estimate-password-strength';
import { passwordStrengthLabel } from '../../../packages/client/src/lib/auth-form/password-strength-label';
import { validateAuthConfirmPassword } from '../../../packages/client/src/lib/auth-form/validate-auth-confirm-password';
import { validateAuthEmail } from '../../../packages/client/src/lib/auth-form/validate-auth-email';
import { validateAuthPassword } from '../../../packages/client/src/lib/auth-form/validate-auth-password';

describe('auth form validation', () => {
  test('email: required, shape, whitespace', () => {
    expect(validateAuthEmail('')).toContain('Enter your email');
    expect(validateAuthEmail('  ')).toContain('Enter your email');
    expect(validateAuthEmail('user')).toContain('name@example.com');
    expect(validateAuthEmail('a@b')).toContain('name@example.com');
    expect(validateAuthEmail('a b@example.com')).toContain('name@example.com');
    expect(validateAuthEmail(' name@example.com ')).toBeNull();
  });

  test('password: sign-up enforces 8, sign-in never blocks on length', () => {
    expect(validateAuthPassword('', 'sign-in')).toContain('Enter your password');
    expect(validateAuthPassword('short', 'sign-up')).toContain('at least 8');
    expect(validateAuthPassword('short', 'sign-in')).toBeNull();
    expect(validateAuthPassword('long-enough', 'sign-up')).toBeNull();
  });

  test('strength: common stays weak, passphrase beats short variety', () => {
    expect(estimatePasswordStrength('password').score).toBe(0);
    expect(estimatePasswordStrength('').label).toBe('Weak');
    const passphrase = estimatePasswordStrength('correct horse battery staple');
    const shortVaried = estimatePasswordStrength('Ab1!xy');
    expect(passphrase.score).toBeGreaterThan(shortVaried.score);
    expect(estimatePasswordStrength('Tr0ub4dor&3xtra-long').score).toBe(3);
  });

  test('confirm password: required and must match', () => {
    expect(validateAuthConfirmPassword('secret123', '')).toBe('required');
    expect(validateAuthConfirmPassword('secret123', 'secret124')).toBe('mismatch');
    expect(validateAuthConfirmPassword('secret123', 'secret123')).toBeNull();
  });

  test('zxcvbn score maps onto the four-segment meter', () => {
    expect(passwordStrengthLabel(0)).toEqual({ score: 0, label: 'Weak' });
    expect(passwordStrengthLabel(2)).toEqual({ score: 2, label: 'Good' });
    expect(passwordStrengthLabel(4)).toEqual({ score: 3, label: 'Strong' });
    expect(passwordStrengthLabel(99).score).toBe(3);
    expect(passwordStrengthLabel(-1).score).toBe(0);
  });

  test('errors: honest copy, no account-existence leak on sign-in', () => {
    expect(
      authErrorMessage({ code: 'INVALID_EMAIL_OR_PASSWORD', message: 'Invalid' }, 'sign-in'),
    ).toContain('Email or password is incorrect');
    expect(authErrorMessage({ message: 'User not found' }, 'sign-in')).toContain(
      'Email or password is incorrect',
    );
    expect(authErrorMessage({ message: 'User already exists' }, 'sign-up')).toContain(
      'Sign in instead',
    );
    expect(authErrorMessage({ status: 429 }, 'sign-in')).toContain('Too many attempts');
    expect(authErrorMessage({ message: 'Failed to fetch' }, 'sign-in')).toContain(
      'could not reach the server',
    );
    expect(authErrorMessage({ message: 'Something odd' }, 'sign-in')).toBe('Something odd');
    expect(authErrorMessage(null, 'sign-in')).toContain('Try again');
    expect(
      authErrorMessage(
        { code: 'FAILED_TO_CREATE_USER', message: 'Failed to create user' },
        'sign-up',
      ),
    ).toContain('Sign-up is closed on this server');
    expect(authErrorMessage({ code: 'SIGNUP_CLOSED' }, 'sign-up')).toContain('Sign in instead');
  });
});

import { passkeySupport } from '../../../packages/client/src/lib/auth-form/passkey-support';

describe('passkey support detection', () => {
  test('secure context + PublicKeyCredential enables ceremonies', () => {
    expect(
      passkeySupport({
        isSecureContext: true,
        hasPublicKeyCredential: true,
        conditionalMediationAvailable: false,
      }),
    ).toEqual({ supported: true, conditionalUi: false });
  });

  test('conditional UI needs mediation on top of support', () => {
    expect(
      passkeySupport({
        isSecureContext: true,
        hasPublicKeyCredential: true,
        conditionalMediationAvailable: true,
      }).conditionalUi,
    ).toBe(true);
    expect(
      passkeySupport({
        isSecureContext: false,
        hasPublicKeyCredential: true,
        conditionalMediationAvailable: true,
      }),
    ).toEqual({ supported: false, conditionalUi: false });
  });

  test('no PublicKeyCredential (e.g. webview) hides everything', () => {
    expect(
      passkeySupport({
        isSecureContext: true,
        hasPublicKeyCredential: false,
        conditionalMediationAvailable: true,
      }).supported,
    ).toBe(false);
  });
});
