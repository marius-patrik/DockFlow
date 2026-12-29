import { describe, expect, test } from 'bun:test';
import { resolveAuthEntryOrder } from '../../src/lib/auth-form/resolve-auth-entry-order';
import { resolveTextDirection } from '../../src/lib/i18n-direction/resolve-text-direction';

describe('resolveAuthEntryOrder (UX §17 passkey-first)', () => {
  test('passkey leads sign-in when enabled and preferred, email stays as fallback', () => {
    expect(
      resolveAuthEntryOrder({ passkeyEnabled: true, preferPasskey: true, mode: 'sign-in' }),
    ).toBe('passkey-first');
  });

  test('preference off keeps email first with passkey secondary', () => {
    expect(
      resolveAuthEntryOrder({ passkeyEnabled: true, preferPasskey: false, mode: 'sign-in' }),
    ).toBe('email-first');
  });

  test('no passkey support or sign-up is email-only', () => {
    expect(
      resolveAuthEntryOrder({ passkeyEnabled: false, preferPasskey: true, mode: 'sign-in' }),
    ).toBe('email-only');
    expect(
      resolveAuthEntryOrder({ passkeyEnabled: true, preferPasskey: true, mode: 'sign-up' }),
    ).toBe('email-only');
  });
});

describe('resolveTextDirection (UX §19 RTL readiness)', () => {
  test('auto follows the locale script', () => {
    expect(resolveTextDirection('auto', 'en')).toBe('ltr');
    expect(resolveTextDirection('auto', 'cs')).toBe('ltr');
    expect(resolveTextDirection('auto', 'ar-EG')).toBe('rtl');
    expect(resolveTextDirection('auto', 'he')).toBe('rtl');
  });

  test('explicit setting mirrors the chrome on demand', () => {
    expect(resolveTextDirection('rtl', 'en')).toBe('rtl');
    expect(resolveTextDirection('ltr', 'ar')).toBe('ltr');
  });

  test('junk setting behaves as auto', () => {
    expect(resolveTextDirection(undefined, 'sk')).toBe('ltr');
    expect(resolveTextDirection('sideways', 'fa')).toBe('rtl');
  });
});
