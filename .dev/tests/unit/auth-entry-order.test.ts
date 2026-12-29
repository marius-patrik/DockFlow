import { describe, expect, test } from 'bun:test';
import { resolveAuthEntryOrder } from '../../../packages/client/src/lib/auth-form/resolve-auth-entry-order';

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
