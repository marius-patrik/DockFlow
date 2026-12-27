import { describe, expect, test } from 'bun:test';
import { authErrorMessage } from '../../src/lib/auth-form/auth-error-message';
import { estimatePasswordStrength } from '../../src/lib/auth-form/estimate-password-strength';
import { validateAuthEmail } from '../../src/lib/auth-form/validate-auth-email';
import { validateAuthPassword } from '../../src/lib/auth-form/validate-auth-password';

describe('auth form validation', () => {
  test('email: required, shape, whitespace', () => {
    expect(validateAuthEmail('')).toContain('Enter your email');
    expect(validateAuthEmail('  ')).toContain('Enter your email');
    expect(validateAuthEmail('patrik')).toContain('name@example.com');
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
  });
});
