import { describe, expect, test } from 'bun:test';
import { changePasswordErrorMessage } from '@/lib/auth-form/change-password-error-message';
import { validateChangePassword } from '@/lib/auth-form/validate-change-password';
import { validateVaultPasswordChange } from '@/lib/auth-form/validate-vault-password-change';
import { resolveProfileEgg } from '@/lib/delight/resolve-profile-egg';
import { iconTokenForClass } from '@/lib/icon-token-for-class';
import { opticalIconStrokeWidth } from '@/lib/optical-icon-stroke';
import { effectiveSessionExpiry } from '@/lib/session-expiry/effective-session-expiry';
import { BUILTIN_PROFILES } from '@/lib/theme-stack';

describe('optical icon stroke (UX §14)', () => {
  test('small token draws heavier, large lighter, base untouched', () => {
    expect(opticalIconStrokeWidth({ strokeWidth: 2, className: 'size-3.5' })).toBe(2.3);
    expect(opticalIconStrokeWidth({ strokeWidth: 2, className: 'size-4' })).toBe(2);
    expect(opticalIconStrokeWidth({ strokeWidth: 2, className: 'size-5' })).toBe(1.8);
    expect(opticalIconStrokeWidth({ strokeWidth: 2, className: 'size-(--icon-size-sm)' })).toBe(
      2.3,
    );
    expect(opticalIconStrokeWidth({ strokeWidth: 2, className: 'size-(--icon-size-lg)' })).toBe(
      1.8,
    );
  });

  test('the user base width scales every token together', () => {
    expect(opticalIconStrokeWidth({ strokeWidth: 1.5, size: 14 })).toBe(1.725);
    expect(opticalIconStrokeWidth({ strokeWidth: '2.5', size: 20 })).toBe(2.25);
    expect(opticalIconStrokeWidth({ strokeWidth: 2 })).toBe(2);
  });

  test('absent or junk width keeps the pack default', () => {
    expect(
      opticalIconStrokeWidth({ strokeWidth: undefined, className: 'size-3.5' }),
    ).toBeUndefined();
    expect(opticalIconStrokeWidth({ strokeWidth: 'wide', className: 'size-3.5' })).toBeUndefined();
    expect(opticalIconStrokeWidth({ strokeWidth: -1 })).toBeUndefined();
  });

  test('class bucketing mirrors the CSS tokens', () => {
    expect(iconTokenForClass('size-3 text-muted-foreground', undefined)).toBe('sm');
    expect(iconTokenForClass('hover:size-4', undefined)).toBe('base');
    expect(iconTokenForClass('size-6', undefined)).toBe('lg');
    expect(iconTokenForClass('text-muted-foreground', 14)).toBe('sm');
    expect(iconTokenForClass(undefined, undefined)).toBe('base');
  });
});

describe('profile Easter eggs (UX §14)', () => {
  test('every built-in profile resolves to the egg its manifest ships', () => {
    for (const profile of BUILTIN_PROFILES) {
      const eggKey = profile.manifest.eggKey;
      expect(eggKey).toBeTruthy();
      if (!eggKey) throw new Error(`built-in profile ${profile.manifest.id} ships no eggKey`);
      expect(resolveProfileEgg(profile.manifest.id, BUILTIN_PROFILES)).toEqual({
        id: profile.manifest.id,
        eggKey,
      });
    }
  });

  test('a user profile shipping an eggKey resolves the same way', () => {
    const mine = [{ manifest: { id: 'mine', eggKey: 'launchpad.profileEggDockflow' } }];
    expect(resolveProfileEgg('mine', mine)).toEqual({
      id: 'mine',
      eggKey: 'launchpad.profileEggDockflow',
    });
  });

  test('no profile and eggless profiles resolve to no egg', () => {
    expect(resolveProfileEgg(null, BUILTIN_PROFILES)).toBeNull();
    expect(resolveProfileEgg(undefined, BUILTIN_PROFILES)).toBeNull();
    expect(resolveProfileEgg('my-custom-profile', BUILTIN_PROFILES)).toBeNull();
    expect(resolveProfileEgg('mine', [{ manifest: { id: 'mine' } }])).toBeNull();
  });
});

describe('effective session expiry (UX §17)', () => {
  const now = Date.parse('2026-12-29T00:00:00Z');

  test('a live session expiry always wins', () => {
    const live = new Date(now + 60_000);
    expect(effectiveSessionExpiry(live, new Date(now - 60_000), now)).toBe(live);
  });

  test('a session that vanished after its deadline still warns expired', () => {
    const last = new Date(now - 60_000);
    expect(effectiveSessionExpiry(null, last, now)).toBe(last);
    expect(effectiveSessionExpiry(undefined, last.toISOString(), now)).toBe(last.toISOString());
  });

  test('signing out before the deadline stays silent', () => {
    expect(effectiveSessionExpiry(null, new Date(now + 60_000), now)).toBeUndefined();
    expect(effectiveSessionExpiry(null, null, now)).toBeUndefined();
    expect(effectiveSessionExpiry(null, 'junk', now)).toBeUndefined();
  });
});

describe('account change password (UX §17)', () => {
  test('valid input has no field errors', () => {
    expect(
      validateChangePassword({
        currentPassword: 'old-password',
        newPassword: 'new-password',
        confirmPassword: 'new-password',
      }),
    ).toEqual({});
  });

  test('each invalid field names its own reason', () => {
    expect(
      validateChangePassword({
        currentPassword: '',
        newPassword: 'short',
        confirmPassword: 'other',
      }),
    ).toEqual({ current: 'current-required', next: 'next-too-short', confirm: 'confirm-mismatch' });
    expect(
      validateChangePassword({
        currentPassword: 'same-password',
        newPassword: 'same-password',
        confirmPassword: 'same-password',
      }),
    ).toEqual({ next: 'next-same-as-current' });
    expect(
      validateChangePassword({
        currentPassword: 'old-password',
        newPassword: '',
        confirmPassword: '',
      }),
    ).toEqual({ next: 'next-required', confirm: 'confirm-required' });
  });

  test('failure copy distinguishes wrong current, no password, and other', () => {
    expect(changePasswordErrorMessage({ code: 'INVALID_PASSWORD', status: 400 })).toBe(
      'wrong-current',
    );
    expect(changePasswordErrorMessage({ status: 401 })).toBe('wrong-current');
    expect(changePasswordErrorMessage({ code: 'CREDENTIAL_ACCOUNT_NOT_FOUND' })).toBe(
      'no-password',
    );
    expect(changePasswordErrorMessage({ status: 500, message: 'boom' })).toBe('failed');
    expect(changePasswordErrorMessage(null)).toBe('failed');
  });
});

describe('vault change password (UX §17)', () => {
  test('valid input has no field errors', () => {
    expect(
      validateVaultPasswordChange({ newPassword: 'long-enough', confirmPassword: 'long-enough' }),
    ).toEqual({});
  });

  test('short and mismatched passwords name their reasons', () => {
    expect(validateVaultPasswordChange({ newPassword: 'short', confirmPassword: 'other' })).toEqual(
      {
        next: 'next-too-short',
        confirm: 'confirm-mismatch',
      },
    );
    expect(validateVaultPasswordChange({ newPassword: '', confirmPassword: '' })).toEqual({
      next: 'next-required',
      confirm: 'confirm-required',
    });
  });
});
