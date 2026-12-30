import { describe, expect, test } from 'bun:test';
import { buildInviteLink } from '../../../packages/client/src/lib/invite-link/build-invite-link';
import { clearPendingInviteToken } from '../../../packages/client/src/lib/invite-link/clear-pending-invite-token';
import { parseInviteToken } from '../../../packages/client/src/lib/invite-link/parse-invite-token';
import {
  type InviteStorage,
  pendingInviteToken,
} from '../../../packages/client/src/lib/invite-link/pending-invite-token';
import { setPendingInviteToken } from '../../../packages/client/src/lib/invite-link/set-pending-invite-token';

/** PLAN row 61: invite link build/parse + pending token storage. */
const TOKEN = 'dfinv_abcDEF123-_xyz';

describe('invite links', () => {
  test('builds an origin invite link and parses it back', () => {
    const link = buildInviteLink('https://dockflow.example/', TOKEN);
    expect(link).toBe(`https://dockflow.example/?invite=${TOKEN}`);
    expect(parseInviteToken(link)).toBe(TOKEN);
    expect(parseInviteToken(`  ${link}  `)).toBe(TOKEN);
  });

  test('parses a bare token and rejects non-invite input', () => {
    expect(parseInviteToken(TOKEN)).toBe(TOKEN);
    expect(parseInviteToken('https://dockflow.example/?invite=other')).toBeNull();
    expect(parseInviteToken('https://dockflow.example/')).toBeNull();
    expect(parseInviteToken('not a link')).toBeNull();
    expect(parseInviteToken('')).toBeNull();
  });

  test('pending token round-trips through storage and clears', () => {
    const map = new Map<string, string>();
    const storage: InviteStorage = {
      getItem: (key) => map.get(key) ?? null,
      setItem: (key, value) => void map.set(key, value),
      removeItem: (key) => void map.delete(key),
    };
    expect(pendingInviteToken(storage)).toBeNull();
    setPendingInviteToken(TOKEN, storage);
    expect(pendingInviteToken(storage)).toBe(TOKEN);
    clearPendingInviteToken(storage);
    expect(pendingInviteToken(storage)).toBeNull();
    // Junk in storage reads as no pending invite.
    map.set('dockflow.pending-invite', 'garbage');
    expect(pendingInviteToken(storage)).toBeNull();
  });
});
