import { describe, expect, test } from 'bun:test';
import { canAdministerAccounts } from '../../../packages/server/src/can-administer-accounts';
import { effectiveAccountRole } from '../../../packages/server/src/effective-account-role';
import { hostAccessChangeAllowed } from '../../../packages/server/src/host-access-change-allowed';
import { roleAssignmentEffects } from '../../../packages/server/src/role-assignment-effects';
import { roleChangeAllowed } from '../../../packages/server/src/role-change-allowed';
import { storedAccountRole } from '../../../packages/server/src/stored-account-role';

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

describe('host access administration (anyone row 37)', () => {
  test('owner administers anyone, including self and admins', () => {
    expect(
      hostAccessChangeAllowed({
        actorRole: 'owner',
        actorId: 'a',
        targetId: 'a',
        targetRole: 'owner',
      }),
    ).toBe(true);
    expect(
      hostAccessChangeAllowed({
        actorRole: 'owner',
        actorId: 'a',
        targetId: 'b',
        targetRole: 'admin',
      }),
    ).toBe(true);
  });
  test('admin administers other members and admins', () => {
    expect(
      hostAccessChangeAllowed({
        actorRole: 'admin',
        actorId: 'a',
        targetId: 'b',
        targetRole: 'member',
      }),
    ).toBe(true);
    expect(
      hostAccessChangeAllowed({
        actorRole: 'admin',
        actorId: 'a',
        targetId: 'b',
        targetRole: 'admin',
      }),
    ).toBe(true);
  });
  test('admin keeps hands off own and owner host access; member administers nobody', () => {
    expect(
      hostAccessChangeAllowed({
        actorRole: 'admin',
        actorId: 'a',
        targetId: 'a',
        targetRole: 'admin',
      }),
    ).toBe(false);
    expect(
      hostAccessChangeAllowed({
        actorRole: 'admin',
        actorId: 'a',
        targetId: 'b',
        targetRole: 'owner',
      }),
    ).toBe(false);
    expect(
      hostAccessChangeAllowed({
        actorRole: 'member',
        actorId: 'a',
        targetId: 'b',
        targetRole: 'member',
      }),
    ).toBe(false);
  });
});

describe('role assignment effects (anyone row 37)', () => {
  test('bootstrap owner assigning admin is persisted as the stored owner', () => {
    expect(
      roleAssignmentEffects({
        actorId: 'a',
        actorStoredRole: 'member',
        targetId: 'b',
        nextRole: 'admin',
      }),
    ).toEqual({ targetRole: 'admin', demoteOtherOwners: false, persistActorAs: 'owner' });
  });
  test('bootstrap owner handing over ownership persists as admin, others demote', () => {
    expect(
      roleAssignmentEffects({
        actorId: 'a',
        actorStoredRole: 'member',
        targetId: 'b',
        nextRole: 'owner',
      }),
    ).toEqual({ targetRole: 'owner', demoteOtherOwners: true, persistActorAs: 'admin' });
  });
  test('stored owner assigning roles leaves own stored role untouched', () => {
    expect(
      roleAssignmentEffects({
        actorId: 'a',
        actorStoredRole: 'owner',
        targetId: 'b',
        nextRole: 'member',
      }),
    ).toEqual({ targetRole: 'member', demoteOtherOwners: false, persistActorAs: null });
    expect(
      roleAssignmentEffects({
        actorId: 'a',
        actorStoredRole: 'owner',
        targetId: 'b',
        nextRole: 'owner',
      }),
    ).toEqual({ targetRole: 'owner', demoteOtherOwners: true, persistActorAs: null });
  });
});
