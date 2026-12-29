import { describe, expect, test } from 'bun:test';
import {
  canAdministerAccounts,
  effectiveAccountRole,
  roleChangeAllowed,
  storedAccountRole,
} from '../../../packages/server/src/account-role';

const first = { id: 'a', email: 'a@example.eu', role: 'member' };
const second = { id: 'b', email: 'b@example.eu', role: 'member' };

describe('account roles (anyone programme)', () => {
  test('bootstrap: first account owns until a stored owner exists', () => {
    expect(effectiveAccountRole(first, [first, second], null)).toBe('owner');
    expect(effectiveAccountRole(second, [first, second], null)).toBe('member');
  });

  test('bootstrap: configured owner email wins over first account', () => {
    expect(effectiveAccountRole(second, [first, second], 'B@example.eu')).toBe('owner');
    expect(effectiveAccountRole(first, [first, second], 'b@example.eu')).toBe('member');
  });

  test('stored owner stops the fallback resurrecting another owner', () => {
    const owner = { ...second, role: 'owner' };
    expect(effectiveAccountRole(first, [first, owner], null)).toBe('member');
    expect(effectiveAccountRole(owner, [first, owner], null)).toBe('owner');
  });

  test('stored admin keeps admin; unknown stored values are member', () => {
    const admin = { ...second, role: 'admin' };
    expect(effectiveAccountRole(admin, [first, admin], null)).toBe('admin');
    expect(storedAccountRole('superuser')).toBe('member');
    expect(storedAccountRole(undefined)).toBe('member');
  });

  test('owner and admin administer accounts, member does not', () => {
    expect(canAdministerAccounts('owner')).toBe(true);
    expect(canAdministerAccounts('admin')).toBe(true);
    expect(canAdministerAccounts('member')).toBe(false);
  });

  test('only owner changes roles; owner cannot demote self', () => {
    expect(
      roleChangeAllowed({ actorRole: 'admin', actorId: 'a', targetId: 'b', nextRole: 'admin' }),
    ).toBe(false);
    expect(
      roleChangeAllowed({ actorRole: 'owner', actorId: 'a', targetId: 'a', nextRole: 'admin' }),
    ).toBe(false);
    expect(
      roleChangeAllowed({ actorRole: 'owner', actorId: 'a', targetId: 'b', nextRole: 'owner' }),
    ).toBe(true);
  });
});
