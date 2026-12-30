import { describe, expect, test } from 'bun:test';
import { consumeInviteSignupGrant } from '../../../packages/server/src/consume-invite-signup-grant';
import { decideSignupAllowed } from '../../../packages/server/src/decide-signup-allowed';
import { INVITE_SIGNUP_GRANT_TTL_MS } from '../../../packages/server/src/invite-signup-grant';
import { classifyTool } from '../../../packages/server/src/mcp/classify-tool';
import { peekInviteSignupGrant } from '../../../packages/server/src/peek-invite-signup-grant';
import { recordInviteSignupGrant } from '../../../packages/server/src/record-invite-signup-grant';

/** PLAN row 92: host login is the gate, invite links admit sign-up. */
describe('invite signup grants', () => {
  test('grant is keyed by normalised email, peekable, single-use', () => {
    const now = 1_700_000_000_000;
    const grant = recordInviteSignupGrant(
      { email: ' Person@Example.EU ', tokenHash: 'a'.repeat(64) },
      now,
    );
    expect(grant.email).toBe('person@example.eu');
    expect(grant.expiresAt).toBe(now + INVITE_SIGNUP_GRANT_TTL_MS);
    expect(peekInviteSignupGrant('person@example.eu', now + 1000)?.tokenHash).toBe('a'.repeat(64));
    expect(peekInviteSignupGrant('other@example.eu', now + 1000)).toBeNull();
    expect(consumeInviteSignupGrant('PERSON@example.eu', now + 2000)?.tokenHash).toBe(
      'a'.repeat(64),
    );
    expect(consumeInviteSignupGrant('person@example.eu', now + 3000)).toBeNull();
  });

  test('expired grants admit nobody and are dropped', () => {
    const now = 1_700_000_100_000;
    recordInviteSignupGrant({ email: 'late@example.eu', tokenHash: 'b'.repeat(64) }, now);
    expect(peekInviteSignupGrant('late@example.eu', now + INVITE_SIGNUP_GRANT_TTL_MS)).toBeNull();
    expect(
      consumeInviteSignupGrant('late@example.eu', now + INVITE_SIGNUP_GRANT_TTL_MS),
    ).toBeNull();
  });

  test('recording again refreshes the grant (same-invite refresh path; a different invite is refused before record, see anyone-invite-fail-closed)', () => {
    const now = 1_700_000_200_000;
    recordInviteSignupGrant({ email: 'swap@example.eu', tokenHash: 'c'.repeat(64) }, now);
    recordInviteSignupGrant({ email: 'swap@example.eu', tokenHash: 'd'.repeat(64) }, now + 1000);
    expect(consumeInviteSignupGrant('swap@example.eu', now + 2000)?.tokenHash).toBe('d'.repeat(64));
  });
});

describe('decideSignupAllowed with invite grant', () => {
  const base = { existingUserCount: 3, email: 'invitee@example.eu', ownerEmail: null };

  test('grant admits registration in closed and bootstrap-after-owner modes', () => {
    expect(decideSignupAllowed({ ...base, mode: 'closed', hasInviteGrant: true })).toBe(true);
    expect(decideSignupAllowed({ ...base, mode: 'bootstrap', hasInviteGrant: true })).toBe(true);
    expect(
      decideSignupAllowed({
        ...base,
        mode: 'bootstrap',
        ownerEmail: 'owner@example.eu',
        hasInviteGrant: true,
      }),
    ).toBe(true);
  });

  test('without a grant the existing modes are unchanged', () => {
    expect(decideSignupAllowed({ ...base, mode: 'closed' })).toBe(false);
    expect(decideSignupAllowed({ ...base, mode: 'closed', hasInviteGrant: false })).toBe(false);
    expect(decideSignupAllowed({ ...base, mode: 'bootstrap' })).toBe(false);
    expect(decideSignupAllowed({ ...base, mode: 'bootstrap', existingUserCount: 0 })).toBe(true);
    expect(decideSignupAllowed({ ...base, mode: 'open' })).toBe(true);
  });
});

describe('invite MCP gating', () => {
  test('preview and claim are confirmation-gated, like create/accept', () => {
    expect(classifyTool('workspaces.invitePreview', 'query')).toBe('gated');
    expect(classifyTool('workspaces.claimInviteForSignup', 'mutation')).toBe('gated');
    expect(classifyTool('workspaces.createInvite', 'mutation')).toBe('gated');
    expect(classifyTool('workspaces.acceptInvite', 'mutation')).toBe('gated');
    expect(classifyTool('hosts.generateSshKey', 'mutation')).toBe('write');
    expect(classifyTool('hosts.deleteSshKey', 'mutation')).toBe('gated');
    expect(classifyTool('hosts.sshKeys', 'query')).toBe('read');
  });
});
