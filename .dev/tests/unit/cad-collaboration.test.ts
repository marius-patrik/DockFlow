import { describe, expect, test } from 'bun:test';
import { appendCadActivity } from '../../../packages/client/src/lib/cad/append-cad-activity';
import { cadAuthorColour } from '../../../packages/client/src/lib/cad/cad-author-colour';
import { cadCollabRoleFor } from '../../../packages/client/src/lib/cad/cad-collab-role-for';
import { cadLinkVerdict } from '../../../packages/client/src/lib/cad/cad-link-verdict';
import { cadLockHeldByOther } from '../../../packages/client/src/lib/cad/cad-lock-held-by-other';
import { cadMentionNotifications } from '../../../packages/client/src/lib/cad/cad-mention-notifications';
import { cadRolePermissions } from '../../../packages/client/src/lib/cad/cad-role-permissions';
import { emptyCadCollaboration } from '../../../packages/client/src/lib/cad/empty-cad-collaboration';
import { extractCadMentions } from '../../../packages/client/src/lib/cad/extract-cad-mentions';
import { normalizeCadCollaboration } from '../../../packages/client/src/lib/cad/normalize-cad-collaboration';
import { planCadOfflineSync } from '../../../packages/client/src/lib/cad/plan-cad-offline-sync';
import { pruneCadPresence } from '../../../packages/client/src/lib/cad/prune-cad-presence';

const fallback = { designId: 7, ownerId: 'owner', ownerName: 'Owner' };

function stateWithShare() {
  const state = emptyCadCollaboration(7, 'owner', 'Owner');
  state.shares.push(
    {
      email: 'ed@example.com',
      userId: 'ed',
      role: 'edit',
      invitedBy: 'Owner',
      invitedAt: '2026-12-27T00:00:00Z',
    },
    {
      email: 'pending@example.com',
      userId: null,
      role: 'view',
      invitedBy: 'Owner',
      invitedAt: '2026-12-27T00:00:00Z',
    },
  );
  return state;
}

describe('cad collaboration roles', () => {
  test('owner is admin, share resolves by id or email, stranger has none', () => {
    const state = stateWithShare();
    expect(cadCollabRoleFor(state, { id: 'owner' })).toBe('admin');
    expect(cadCollabRoleFor(state, { id: 'ed' })).toBe('edit');
    expect(cadCollabRoleFor(state, { id: 'other', email: 'Pending@Example.com' })).toBe('view');
    expect(cadCollabRoleFor(state, { id: 'stranger' })).toBeNull();
  });

  test('permission matrix', () => {
    expect(cadRolePermissions('view')).toEqual({
      view: true,
      comment: false,
      edit: false,
      share: false,
      lock: false,
    });
    expect(cadRolePermissions('comment').comment).toBe(true);
    expect(cadRolePermissions('edit').lock).toBe(true);
    expect(cadRolePermissions('admin').share).toBe(true);
    expect(cadRolePermissions(null).view).toBe(false);
  });
});

describe('cad collaboration links + lock', () => {
  test('link verdicts: ok, revoked, expired, password', () => {
    const state = emptyCadCollaboration(7, 'owner', 'Owner');
    state.links.push(
      {
        id: 'a',
        tokenHash: 'hash-a',
        role: 'view',
        isPublic: true,
        passwordSalt: null,
        passwordHash: null,
        expiresAt: null,
        createdBy: 'Owner',
        createdAt: '',
        revokedAt: null,
      },
      {
        id: 'b',
        tokenHash: 'hash-b',
        role: 'view',
        isPublic: false,
        passwordSalt: 'salt',
        passwordHash: 'salted',
        expiresAt: '2020-01-01T00:00:00Z',
        createdBy: 'Owner',
        createdAt: '',
        revokedAt: null,
      },
    );
    expect(cadLinkVerdict(state, 'hash-a', null).ok).toBe(true);
    expect(cadLinkVerdict(state, 'nope', null)).toEqual({ ok: false, reason: 'not-found' });
    expect(cadLinkVerdict(state, 'hash-b', () => 'salted')).toEqual({
      ok: false,
      reason: 'expired',
    });
    state.links[1]!.expiresAt = null;
    expect(cadLinkVerdict(state, 'hash-b', null)).toEqual({ ok: false, reason: 'password' });
    expect(cadLinkVerdict(state, 'hash-b', () => 'wrong')).toEqual({
      ok: false,
      reason: 'password',
    });
    expect(cadLinkVerdict(state, 'hash-b', () => 'salted').ok).toBe(true);
    state.links[0]!.revokedAt = '2026-12-27T00:00:00Z';
    expect(cadLinkVerdict(state, 'hash-a', null)).toEqual({ ok: false, reason: 'revoked' });
  });

  test('lock held by other until expiry', () => {
    const state = emptyCadCollaboration(7, 'owner', 'Owner');
    state.lock = {
      userId: 'ed',
      userName: 'Ed',
      acquiredAt: '',
      expiresAt: new Date(Date.now() + 60_000).toISOString(),
    };
    expect(cadLockHeldByOther(state, 'owner')?.userName).toBe('Ed');
    expect(cadLockHeldByOther(state, 'ed')).toBeNull();
    state.lock.expiresAt = new Date(Date.now() - 1000).toISOString();
    expect(cadLockHeldByOther(state, 'owner')).toBeNull();
  });
});

describe('cad collaboration comments + mentions', () => {
  test('mentions extracted and notified, not to self', () => {
    expect(extractCadMentions('hi @Ed and @ed@example.com, cc @ed')).toEqual([
      'ed',
      'ed@example.com',
    ]);
    const state = stateWithShare();
    state.comments.push({
      id: 'c1',
      authorId: 'owner',
      authorName: 'Owner',
      body: '@ed@example.com check this face',
      mentions: ['ed@example.com'],
      createdAt: '2026-12-27T01:00:00Z',
      target: { kind: 'face', id: 'f1', label: 'Top face' },
      markup: [],
      replies: [],
      resolved: false,
      resolvedBy: null,
    });
    const notes = cadMentionNotifications(state, { id: 'ed', email: 'ed@example.com' });
    expect(notes).toHaveLength(1);
    expect(cadMentionNotifications(state, { id: 'owner', email: 'ed@example.com' })).toHaveLength(
      0,
    );
  });

  test('junk normalisation drops bad shares/comments, clamps markup', () => {
    const state = normalizeCadCollaboration(
      {
        shares: [{ email: 'nope' }, { email: 'A@B.com', role: 'bogus' }],
        comments: [
          { id: 'x', body: '' },
          {
            id: 'y',
            body: 'ok',
            target: { kind: 'edge', id: 'e1', label: 'Edge' },
            markup: [
              {
                points: [
                  { x: -1, y: 2 },
                  { x: 0.5, y: 0.5 },
                ],
              },
            ],
          },
        ],
        activity: [{ id: 'a', summary: 'did', kind: 'bogus' }],
        lock: { userId: '' },
      },
      fallback,
    );
    expect(state.shares).toEqual([expect.objectContaining({ email: 'a@b.com', role: 'view' })]);
    expect(state.comments).toHaveLength(1);
    expect(state.comments[0]!.markup[0]!.points[0]).toEqual({ x: 0, y: 1 });
    expect(state.activity[0]!.kind).toBe('save');
    expect(state.lock).toBeNull();
  });
});

describe('cad collaboration presence + offline', () => {
  test('presence prunes stale, colour is deterministic', () => {
    const now = Date.now();
    const entries = pruneCadPresence(
      [
        {
          userId: 'a',
          userName: 'A',
          colour: cadAuthorColour('a'),
          activeComponent: null,
          selection: [],
          lastSeenAt: new Date(now).toISOString(),
        },
        {
          userId: 'b',
          userName: 'B',
          colour: cadAuthorColour('b'),
          activeComponent: null,
          selection: [],
          lastSeenAt: new Date(now - 60_000).toISOString(),
        },
      ],
      now,
    );
    expect(entries.map((e) => e.userId)).toEqual(['a']);
    expect(cadAuthorColour('a')).toBe(cadAuthorColour('a'));
    expect(cadAuthorColour('a')).not.toBe(cadAuthorColour('b'));
  });

  test('offline plan: comments apply, stale save conflicts and blocks later saves', () => {
    const base = '2026-12-27T00:00:00.000Z';
    const plan = planCadOfflineSync(
      [
        { id: '1', kind: 'comment', baseUpdatedAt: base, queuedAt: base, body: 'hi' },
        { id: '2', kind: 'save', baseUpdatedAt: 'stale', queuedAt: base },
        { id: '3', kind: 'save', baseUpdatedAt: base, queuedAt: base },
        { id: '4', kind: 'comment', baseUpdatedAt: base, queuedAt: base, body: 'yo' },
      ],
      base,
    );
    expect(plan.apply.map((o) => o.id)).toEqual(['1', '4']);
    expect(plan.conflicts.map((o) => o.id)).toEqual(['2', '3']);
    const fresh = planCadOfflineSync(
      [{ id: '1', kind: 'save', baseUpdatedAt: base, queuedAt: base }],
      base,
    );
    expect(fresh.apply).toHaveLength(1);
  });

  test('activity appends newest first and caps', () => {
    let state = emptyCadCollaboration(7, 'owner', 'Owner');
    for (let i = 0; i < 205; i++) {
      state = appendCadActivity(state, { kind: 'save', actorName: 'O', summary: `s${i}` }, `${i}`);
    }
    expect(state.activity).toHaveLength(200);
    expect(state.activity[0]!.summary).toBe('s204');
  });
});
