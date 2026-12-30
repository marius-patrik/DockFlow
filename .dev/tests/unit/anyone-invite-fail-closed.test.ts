import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { inviteSignupGrantClaimDecision } from '../../../packages/server/src/invite-signup-grant-claim-decision';

/**
 * PLAN row 92 (anyone invite links, issue #275): host login is the gate, invite
 * links admit sign-up + join — and the claim paths fail closed.
 * A live signup grant cannot be overwritten by a different invite,
 * the accept claim re-checks expiry atomically, and invites into a
 * deleted workspace refuse instead of joining/burning the token.
 */
describe('signup grant first-claim-wins', () => {
  const hashA = 'a'.repeat(64);
  const hashB = 'b'.repeat(64);

  test('no live grant records a fresh claim', () => {
    expect(inviteSignupGrantClaimDecision(null, hashA)).toBe('record');
  });

  test('re-presenting the same invite refreshes its own grant', () => {
    expect(inviteSignupGrantClaimDecision({ tokenHash: hashA }, hashA)).toBe('refresh');
  });

  test('a different invite cannot overwrite a live grant', () => {
    expect(inviteSignupGrantClaimDecision({ tokenHash: hashA }, hashB)).toBe('conflict');
  });
});

describe('invite claim paths fail closed (source contract)', () => {
  const source = readFileSync(
    path.join(import.meta.dir, '../../../packages/server/src/workspaces.ts'),
    'utf8',
  );

  test('claimInviteForSignup consults the live grant before recording', () => {
    const claim = source.slice(source.indexOf('claimInviteForSignup'));
    expect(claim).toContain('inviteSignupGrantClaimDecision(peekInviteSignupGrant(email)');
    expect(claim.indexOf("decision === 'conflict'")).toBeLessThan(
      claim.indexOf('recordInviteSignupGrant({ email, tokenHash })'),
    );
  });

  test('acceptInvite re-checks expiry inside the atomic claim update', () => {
    const accept = source.slice(source.indexOf('acceptInvite:'), source.indexOf('invitePreview:'));
    expect(accept).toContain('gt(workspaceInvites.expiresAt, new Date())');
    expect(accept).toContain('isNull(workspaceInvites.revokedAt)');
    expect(accept).toContain('isNull(workspaceInvites.acceptedAt)');
  });

  test('acceptInvite refuses a deleted workspace instead of joining it', () => {
    const accept = source.slice(source.indexOf('acceptInvite:'), source.indexOf('invitePreview:'));
    expect(accept).toContain('if (!workspace) {');
    expect(accept).toContain("message: 'Workspace not found'");
    // The refusal precedes the audit write, and the throw rolls the
    // claim + membership back with the transaction.
    expect(accept.indexOf('if (!workspace)')).toBeLessThan(
      accept.indexOf("action: 'workspace.invite.accepted'"),
    );
  });

  test('createInvite refuses a deleted workspace', () => {
    const create = source.slice(source.indexOf('createInvite:'), source.indexOf('listInvites:'));
    expect(create).toContain('isNull(workspaces.deletedAt)');
    expect(create).toContain('if (!liveWorkspace)');
    expect(create.indexOf('if (!liveWorkspace)')).toBeLessThan(
      create.indexOf('.insert(workspaceInvites)'),
    );
  });
});
