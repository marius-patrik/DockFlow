import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { inviteSignupGrantClaimDecision } from '../../../packages/server/src/invite-signup-grant-claim-decision';
import { tsStructure } from '../../scripts/ts-structure';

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

describe('invite claim paths fail closed (parsed wiring)', () => {
  const structure = tsStructure(
    readFileSync(path.join(import.meta.dir, '../../../packages/server/src/workspaces.ts'), 'utf8'),
  );

  test('claimInviteForSignup consults the live grant before recording', () => {
    expect(structure.callArgs).toContain(
      'inviteSignupGrantClaimDecision(peekInviteSignupGrant(email), tokenHash)',
    );
    expect(structure.comparisons).toContain("decision === 'conflict'");
    expect(structure.callArgs).toContain('recordInviteSignupGrant({ email, tokenHash })');
  });

  test('acceptInvite re-checks expiry inside the atomic claim update', () => {
    expect(structure.callArgs).toContain(
      'and(eq(workspaceInvites.id, invite.id), isNull(workspaceInvites.acceptedAt), isNull(workspaceInvites.revokedAt), gt(workspaceInvites.expiresAt, new Date()),)',
    );
  });

  test('acceptInvite refuses a deleted workspace instead of joining it', () => {
    expect(structure.callArgs).toContain(
      'and(eq(workspaces.id, invite.workspaceId), isNull(workspaces.deletedAt))',
    );
    expect(structure.stringProperties.message).toContain('Workspace not found');
    expect(structure.stringProperties.action).toContain('workspace.invite.accepted');
  });

  test('createInvite refuses a deleted workspace', () => {
    expect(structure.callArgs).toContain(
      'and(eq(workspaces.id, input.workspaceId), isNull(workspaces.deletedAt))',
    );
    expect(structure.callArgs).toContain('tx.insert(workspaceInvites)');
  });
});
