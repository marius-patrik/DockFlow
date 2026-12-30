import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import {
  consumeInviteSignupGrant,
  INVITE_SIGNUP_GRANT_TTL_MS,
  peekInviteSignupGrant,
  recordInviteSignupGrant,
  restoreInviteSignupGrant,
} from '../../../packages/server/src/invite-signup-grant';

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

describe('sign-up accept fails closed (source contract)', () => {
  const source = readFileSync(
    path.join(import.meta.dir, '../../../packages/server/src/accept-invite-signup.ts'),
    'utf8',
  );

  test('the atomic claim re-checks expiry, revoked, and accepted', () => {
    const claim = source.slice(source.indexOf('.update(workspaceInvites)'));
    expect(claim).toContain('gt(workspaceInvites.expiresAt, new Date())');
    expect(claim).toContain('isNull(workspaceInvites.revokedAt)');
    expect(claim).toContain('isNull(workspaceInvites.acceptedAt)');
    expect(claim.indexOf('gt(workspaceInvites.expiresAt')).toBeLessThan(
      claim.indexOf('.returning('),
    );
  });

  test('a deleted workspace refuses before the audit write, rolling back', () => {
    expect(source).toContain('isNull(workspaces.deletedAt)');
    expect(source).toContain('throw new InviteWorkspaceGoneError');
    expect(source.indexOf('throw new InviteWorkspaceGoneError')).toBeLessThan(
      source.indexOf("action: 'workspace.invite.accepted'"),
    );
    // The sentinel is caught outside the transaction and reported as
    // the documented null (account exists, token not burned).
    expect(source).toContain('if (error instanceof InviteWorkspaceGoneError) return null;');
  });

  test('a transient failure restores the grant and still rethrows', () => {
    const restore = source.indexOf('restoreInviteSignupGrant(grant);');
    expect(restore).toBeGreaterThan(-1);
    expect(source.indexOf('throw error;', restore)).toBeGreaterThan(restore);
  });
});
