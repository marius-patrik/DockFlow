import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import {
  workspaceInvites,
  workspaceMembers,
  workspaces,
} from '../../../packages/client/src/db/workspace-schema';
import {
  setRlsUserId,
  setRlsWorkspaceId,
  validateWorkspaceInput,
  validateWorkspaceRole,
  workspaceRoleAtLeast,
} from '../../../packages/server/src/workspace-rls';

/** TODO row 118 / issue #322: workspaces + membership + RLS foundation. */
describe('workspace schema', () => {
  test('RLS enabled with owner/member policies, fail-closed principal', () => {
    const ws = getTableConfig(workspaces);
    expect(ws.name).toBe('workspaces');
    expect(ws.enableRLS).toBe(true);
    expect(ws.policies.map((p) => p.name).sort()).toEqual([
      'workspaces_member_select',
      'workspaces_owner_all',
      'workspaces_owner_transfer',
    ]);
    const members = getTableConfig(workspaceMembers);
    expect(members.enableRLS).toBe(true);
    expect(members.policies.map((p) => p.name).sort()).toEqual([
      'workspace_members_admin_all',
      'workspace_members_self_insert',
      'workspace_members_self_select',
    ]);
    const invites = getTableConfig(workspaceInvites);
    expect(invites.enableRLS).toBe(true);
    expect(invites.policies.map((p) => p.name).sort()).toEqual([
      'workspace_invites_admin_all',
      'workspace_invites_token_claim',
      'workspace_invites_token_select',
    ]);
  });

  test('checks guard name, slug and role', () => {
    expect(
      getTableConfig(workspaces)
        .checks.map((c) => c.name)
        .sort(),
    ).toEqual([
      'workspaces_kind',
      'workspaces_name_nonempty',
      'workspaces_slug_kebab',
      'workspaces_storage_bytes_nonnegative',
    ]);
    expect(getTableConfig(workspaceMembers).checks.map((c) => c.name)).toEqual([
      'workspace_members_role',
    ]);
  });
});

describe('workspace validation', () => {
  test('trims and accepts a valid workspace', () => {
    expect(validateWorkspaceInput({ ownerId: ' u1 ', name: ' Team ', slug: 'team-1' })).toEqual({
      ownerId: 'u1',
      name: 'Team',
      slug: 'team-1',
    });
  });

  test('rejects empty owner/name and non-kebab slug', () => {
    expect(() => validateWorkspaceInput({ ownerId: ' ', name: 'T', slug: 't' })).toThrow();
    expect(() => validateWorkspaceInput({ ownerId: 'u', name: ' ', slug: 't' })).toThrow();
    expect(() => validateWorkspaceInput({ ownerId: 'u', name: 'T', slug: 'Team_1' })).toThrow();
    expect(() => validateWorkspaceInput({ ownerId: 'u', name: 'T', slug: '-t' })).toThrow();
  });

  test('role validation and hierarchy', () => {
    expect(validateWorkspaceRole('admin')).toBe('admin');
    expect(() => validateWorkspaceRole('superuser')).toThrow();
    expect(workspaceRoleAtLeast('owner', 'admin')).toBe(true);
    expect(workspaceRoleAtLeast('member', 'admin')).toBe(false);
    expect(workspaceRoleAtLeast('member', 'member')).toBe(true);
  });

  test('setRlsUserId refuses an empty principal before executing', async () => {
    let executed = false;
    const tx = {
      execute: async () => {
        executed = true;
      },
    };
    await expect(setRlsUserId(tx, '  ')).rejects.toThrow();
    expect(executed).toBe(false);
    await setRlsUserId(tx, 'u1');
    expect(executed).toBe(true);
  });

  test('setRlsWorkspaceId accepts a uuid and refuses anything else', async () => {
    let executed = false;
    const tx = {
      execute: async () => {
        executed = true;
      },
    };
    await expect(setRlsWorkspaceId(tx, 'not-a-uuid')).rejects.toThrow();
    expect(executed).toBe(false);
    await setRlsWorkspaceId(tx, '123e4567-e89b-12d3-a456-426614174000');
    expect(executed).toBe(true);
  });
});
