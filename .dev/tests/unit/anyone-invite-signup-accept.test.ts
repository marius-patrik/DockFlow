import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { consumeInviteSignupGrant } from '../../../packages/server/src/consume-invite-signup-grant';
import {
  INVITE_SIGNUP_GRANT_TTL_MS,
  restoreInviteSignupGrant,
} from '../../../packages/server/src/invite-signup-grant';
import { peekInviteSignupGrant } from '../../../packages/server/src/peek-invite-signup-grant';
import { recordInviteSignupGrant } from '../../../packages/server/src/record-invite-signup-grant';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * PLAN row 92 (anyone invite links, issue #275), second slice: the sign-up accept
 * path (`acceptInviteForNewUser`) fails closed with the same rules
 * as `workspaces.acceptInvite` — expiry re-checked in the atomic
 * claim, a deleted workspace refuses with claim + membership rolled
 * back — and a transient failure restores the consumed grant instead
 * of burning it.
 */
describe('signup grant restore after a failed accept', () => {
  test('a consumed grant restores with its original expiry and stays single-use', () => {
    const now = 1_700_000_300_000;
    const grant = recordInviteSignupGrant(
      { email: 'retry@example.eu', tokenHash: 'e'.repeat(64) },
      now,
    );
    expect(consumeInviteSignupGrant('retry@example.eu', now + 1000)).toEqual(grant);
    expect(restoreInviteSignupGrant(grant, now + 2000)).toBe(true);
    const restored = peekInviteSignupGrant('retry@example.eu', now + 3000);
    expect(restored?.tokenHash).toBe('e'.repeat(64));
    expect(restored?.expiresAt).toBe(now + INVITE_SIGNUP_GRANT_TTL_MS);
    expect(consumeInviteSignupGrant('retry@example.eu', now + 4000)?.tokenHash).toBe(
      'e'.repeat(64),
    );
    expect(consumeInviteSignupGrant('retry@example.eu', now + 5000)).toBeNull();
  });

  test('restore never overwrites a newer live claim for the email', () => {
    const now = 1_700_000_400_000;
    const stale = recordInviteSignupGrant(
      { email: 'newer@example.eu', tokenHash: 'f'.repeat(64) },
      now,
    );
    consumeInviteSignupGrant('newer@example.eu', now + 1000);
    recordInviteSignupGrant({ email: 'newer@example.eu', tokenHash: '0'.repeat(64) }, now + 2000);
    expect(restoreInviteSignupGrant(stale, now + 3000)).toBe(false);
    expect(peekInviteSignupGrant('newer@example.eu', now + 4000)?.tokenHash).toBe('0'.repeat(64));
  });

  test('an expired grant is not restored', () => {
    const now = 1_700_000_500_000;
    const grant = recordInviteSignupGrant(
      { email: 'gone@example.eu', tokenHash: '1'.repeat(64) },
      now,
    );
    consumeInviteSignupGrant('gone@example.eu', now + 1000);
    expect(restoreInviteSignupGrant(grant, now + INVITE_SIGNUP_GRANT_TTL_MS)).toBe(false);
    expect(peekInviteSignupGrant('gone@example.eu', now + INVITE_SIGNUP_GRANT_TTL_MS)).toBeNull();
  });
});

describe('sign-up accept fails closed (parsed wiring)', () => {
  const structure = tsStructure(
    readFileSync(
      path.join(import.meta.dir, '../../../packages/server/src/accept-invite-signup.ts'),
      'utf8',
    ),
  );

  test('the atomic claim re-checks expiry, revoked, and accepted', () => {
    expect(structure.callArgs).toContain(
      'and(eq(workspaceInvites.id, invite.id), isNull(workspaceInvites.acceptedAt), isNull(workspaceInvites.revokedAt), gt(workspaceInvites.expiresAt, new Date()),)',
    );
    expect(structure.callArgs).toContain('tx.update(workspaceInvites)');
  });

  test('a deleted workspace refuses before the audit write, rolling back', () => {
    expect(structure.callArgs).toContain(
      'and(eq(workspaces.id, invite.workspaceId), isNull(workspaces.deletedAt))',
    );
    expect(structure.calls).toContain("InviteWorkspaceGoneError('Workspace not found')");
    expect(structure.stringProperties.action).toEqual(['workspace.invite.accepted']);
    // The sentinel is caught outside the transaction and reported as
    // the documented null (account exists, token not burned).
    expect(structure.callArgs).toContain('if(error instanceof InviteWorkspaceGoneError)');
  });

  test('a transient failure restores the grant and still rethrows', () => {
    expect(structure.callArgs).toContain('restoreInviteSignupGrant(grant)');
    expect(structure.identifiers).toContain('restoreInviteSignupGrant');
  });
});
