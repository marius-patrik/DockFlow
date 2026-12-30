import { describe, expect, test } from 'bun:test';
import { getTableConfig } from 'drizzle-orm/pg-core';
import { canInviteAtRole } from '../../../packages/server/src/can-invite-at-role';
import { workspaceInvites } from '../../../packages/server/src/db/workspace-schema';
import { generateWorkspaceInviteToken } from '../../../packages/server/src/generate-workspace-invite-token';
import { hashWorkspaceInviteToken } from '../../../packages/server/src/hash-workspace-invite-token';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';
import { validateWorkspaceInviteInput } from '../../../packages/server/src/validate-workspace-invite-input';
import { workspaceInviteRejection } from '../../../packages/server/src/workspace-invite-rejection';

/** TODO row 102: workspace invites — single-use, hashed, role-safe. */
describe('workspace invite schema', () => {
  test('RLS on, admin + token-scoped policies, role/token/email/expiry checks', () => {
    const invites = getTableConfig(workspaceInvites);
    expect(invites.name).toBe('workspace_invites');
    expect(invites.enableRLS).toBe(true);
    // Admins manage invites; an invitee (not a member yet) can select
    // and claim exactly the row whose token hash they presented.
    expect(invites.policies.map((p) => `${p.name}:${p.for}`)).toEqual([
      'workspace_invites_admin_all:all',
      'workspace_invites_token_select:select',
      'workspace_invites_token_claim:update',
    ]);
    expect(invites.checks.map((c) => c.name).sort()).toEqual([
      'workspace_invites_email',
      'workspace_invites_expiry',
      'workspace_invites_role',
      'workspace_invites_token_hash',
    ]);
  });
});

describe('workspace invite tokens', () => {
  test('prefixed, unique, hash is sha256 hex and stable', () => {
    const a = generateWorkspaceInviteToken();
    const b = generateWorkspaceInviteToken();
    expect(a.startsWith('dfinv_')).toBe(true);
    expect(a).not.toBe(b);
    expect(hashWorkspaceInviteToken(a)).toMatch(/^[0-9a-f]{64}$/);
    expect(hashWorkspaceInviteToken(a)).toBe(hashWorkspaceInviteToken(` ${a} `));
    expect(hashWorkspaceInviteToken(a)).not.toBe(hashWorkspaceInviteToken(b));
  });
});

describe('workspace invite input', () => {
  const now = new Date('2026-12-28T16:00:00Z');

  test('normalises email, defaults 7-day expiry', () => {
    const input = validateWorkspaceInviteInput(
      { email: ' Person@Example.EU ', role: 'member' },
      now,
    );
    expect(input.email).toBe('person@example.eu');
    expect(input.expiresAt.toISOString()).toBe('2027-01-04T16:00:00.000Z');
  });

  test('open invite has no email; owner role and bad expiry rejected', () => {
    expect(
      validateWorkspaceInviteInput({ role: 'admin', expiresInDays: 30 }, now).email,
    ).toBeNull();
    expect(() => validateWorkspaceInviteInput({ role: 'owner' }, now)).toThrow();
    expect(() => validateWorkspaceInviteInput({ role: 'member', expiresInDays: 0 }, now)).toThrow();
    expect(() =>
      validateWorkspaceInviteInput({ role: 'member', expiresInDays: 31 }, now),
    ).toThrow();
    expect(() =>
      validateWorkspaceInviteInput({ email: 'not-an-email', role: 'member' }, now),
    ).toThrow();
  });
});

describe('who may invite whom', () => {
  test('owner invites admin/member, admin member only, member nobody', () => {
    expect(canInviteAtRole('owner', 'admin')).toBe(true);
    expect(canInviteAtRole('owner', 'member')).toBe(true);
    expect(canInviteAtRole('admin', 'admin')).toBe(false);
    expect(canInviteAtRole('admin', 'member')).toBe(true);
    expect(canInviteAtRole('member', 'member')).toBe(false);
  });
});

describe('invite usability', () => {
  const now = new Date('2026-12-28T16:00:00Z');
  const base = {
    email: 'person@example.eu',
    expiresAt: new Date('2027-01-04T16:00:00Z'),
    acceptedAt: null,
    revokedAt: null,
  };

  test('usable for the invited email, case-insensitive', () => {
    expect(workspaceInviteRejection(base, 'Person@Example.eu', now)).toBeNull();
    expect(workspaceInviteRejection({ ...base, email: null }, 'anyone@example.eu', now)).toBeNull();
  });

  test('revoked, accepted, expired and wrong email all reject', () => {
    expect(workspaceInviteRejection({ ...base, revokedAt: now }, base.email, now)).toBe('revoked');
    expect(workspaceInviteRejection({ ...base, acceptedAt: now }, base.email, now)).toBe(
      'accepted',
    );
    expect(workspaceInviteRejection({ ...base, expiresAt: now }, base.email, now)).toBe('expired');
    expect(workspaceInviteRejection(base, 'other@example.eu', now)).toBe('email-mismatch');
  });
});

describe('MCP gating', () => {
  test('invite create/accept/revoke are confirmation-gated, list is read', () => {
    expect(classifyTool('workspaces.createInvite', 'mutation')).toBe('gated');
    expect(classifyTool('workspaces.acceptInvite', 'mutation')).toBe('gated');
    expect(classifyTool('workspaces.revokeInvite', 'mutation')).toBe('gated');
    expect(classifyTool('workspaces.list', 'query')).toBe('read');
  });
});
