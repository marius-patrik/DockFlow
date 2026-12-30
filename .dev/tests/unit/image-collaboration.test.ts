import { describe, expect, test } from 'bun:test';
import {
  acquireLock,
  activePresence,
  addComment,
  addGuestComment,
  addShareLink,
  addVersionEntry,
  commentSummary,
  contentChecksum,
  deliverMentionNotifications,
  documentFonts,
  effectiveRole,
  emptyCollaborationState,
  extractMentions,
  flushOfflineQueue,
  followTarget,
  fontSyncStatus,
  guestCommentLink,
  inviteExpired,
  licenseStockAsset,
  lockStatus,
  markMentionNotificationsRead,
  mentionInbox,
  mentionRecipients,
  normalizeCollaborationState,
  normalizePresenceRect,
  queueOfflineOp,
  remotePresence,
  redeemableLink,
  releaseLock,
  replyAsGuest,
  replyToComment,
  responsiveStatus,
  rolePermissions,
  searchStock,
  setCommentResolved,
  setInviteStatus,
  shareLibrary,
  stockWatermarkPlan,
  syncStatus,
  teamWorkspaceSummary,
  upsertInvite,
  upsertPresence,
} from '../../../packages/client/src/lib/image-collaboration';

const now = new Date('2026-12-27T12:00:00.000Z');
const base = () =>
  emptyCollaborationState('doc-1', 'owner-1', 'Owner@Example.com', now.toISOString());

describe('image collaboration roles + invites (§24)', () => {
  test('permission ladder viewer < commenter < editor < owner', () => {
    expect(rolePermissions(null).view).toBe(false);
    expect(rolePermissions('viewer')).toMatchObject({ view: true, comment: false, edit: false });
    expect(rolePermissions('commenter')).toMatchObject({ comment: true, edit: false });
    expect(rolePermissions('editor')).toMatchObject({
      edit: true,
      share: false,
      restoreVersion: true,
    });
    expect(rolePermissions('owner')).toMatchObject({ share: true, deleteDocument: true });
  });

  test('invite lifecycle: pending grants nothing, accepted grants role, expiry', () => {
    let state = upsertInvite(base(), {
      id: 'inv-1',
      email: ' Ana@Example.com ',
      role: 'editor',
      expiresDays: 7,
      now,
    });
    expect(state.invites[0]?.email).toBe('ana@example.com');
    expect(effectiveRole(state, { id: 'ana-1', email: 'ana@example.com' })).toBeNull();
    const invite = state.invites[0];
    expect(invite).toBeDefined();
    if (!invite) throw new Error('invite missing after upsertInvite');
    expect(inviteExpired(invite, new Date(now.getTime() + 8 * 86_400_000))).toBe(true);
    state = setInviteStatus(state, 'inv-1', 'accepted', { id: 'ana-1', name: 'Ana' }, now);
    expect(effectiveRole(state, { id: 'ana-1', email: null })).toBe('editor');
    expect(effectiveRole(state, { id: 'owner-1' })).toBe('owner');
    // Re-inviting updates role without duplicating or un-accepting.
    state = upsertInvite(state, { id: 'inv-2', email: 'ana@example.com', role: 'viewer', now });
    expect(state.invites).toHaveLength(1);
    expect(state.invites[0]).toMatchObject({ role: 'viewer', status: 'accepted' });
    expect(() => upsertInvite(base(), { id: 'x', email: 'nope', role: 'viewer', now })).toThrow();
    expect(() =>
      upsertInvite(base(), { id: 'x', email: 'owner@example.com', role: 'viewer', now }),
    ).toThrow();
  });

  test('share links store hashes only and honour expiry/revocation', () => {
    const hash = 'a'.repeat(64);
    const state = addShareLink(base(), {
      id: 'link-1',
      tokenHash: hash,
      role: 'commenter',
      allowGuestComment: true,
      expiresDays: 1,
      now,
    });
    expect(redeemableLink(state, hash, now)?.role).toBe('commenter');
    expect(redeemableLink(state, hash, new Date(now.getTime() + 2 * 86_400_000))).toBeNull();
    const revoked = {
      ...state,
      links: state.links.map((l) => ({ ...l, revokedAt: now.toISOString() })),
    };
    expect(redeemableLink(revoked, hash, now)).toBeNull();
    expect(state.links.map((l) => Object.keys(l).sort())).toEqual([
      expect.arrayContaining(['tokenHash']),
    ]);
    expect(JSON.stringify(state).split('token-plaintext')).toHaveLength(1);
  });
});

describe('comments, presence, lock (§24)', () => {
  test('comment pins, replies, mentions, resolve summary', () => {
    let state = addComment(base(), {
      id: 'c-1',
      authorId: 'ana-1',
      authorName: 'Ana',
      x: 1.4,
      y: -0.2,
      body: 'Tighten this crop @owner@example.com and @username',
      now,
    });
    expect(state.comments[0]).toMatchObject({ x: 1, y: 0, resolved: false });
    expect(extractMentions(state.comments[0]?.body ?? '')).toEqual([
      'owner@example.com',
      'username',
    ]);
    state = replyToComment(state, 'c-1', {
      id: 'r-1',
      authorId: 'owner-1',
      authorName: 'Owner',
      body: 'Done @ana',
      now,
    });
    state = setCommentResolved(state, 'c-1', true, 'owner-1', now);
    expect(commentSummary(state)).toMatchObject({
      total: 1,
      unresolved: 0,
      resolved: 1,
      replies: 1,
    });
    expect(() =>
      addComment(base(), { id: 'c-2', authorId: 'a', authorName: 'A', x: 0, y: 0, body: '  ' }),
    ).toThrow();
  });

  test('presence expires and the edit lock is exclusive + renewable', () => {
    let state = upsertPresence(base(), {
      userId: 'ana-1',
      name: 'Ana',
      cursor: { x: 0.25, y: 0.75 },
      selectionLabel: 'rect',
      layerId: 'l1',
      now,
    });
    expect(activePresence(state, now)).toHaveLength(1);
    expect(activePresence(state, new Date(now.getTime() + 60_000))).toHaveLength(0);
    const first = acquireLock(state, { id: 'ana-1', name: 'Ana' }, now);
    expect(first.acquired).toBe(true);
    state = first.state;
    const blocked = acquireLock(state, { id: 'bob-1', name: 'Bob' }, now);
    expect(blocked.acquired).toBe(false);
    expect(blocked.heldBy?.name).toBe('Ana');
    // After expiry another editor can take it; release only by holder/force.
    const later = new Date(now.getTime() + 121_000);
    expect(lockStatus(state, later)).toBeNull();
    expect(acquireLock(state, { id: 'bob-1', name: 'Bob' }, later).acquired).toBe(true);
    expect(releaseLock(state, 'bob-1').lock).not.toBeNull();
    expect(releaseLock(state, 'ana-1').lock).toBeNull();
  });
});

describe('cloud versions, sync, libraries, fonts, stock (§24)', () => {
  test('version entries cap and checksum is content-derived', () => {
    let state = base();
    for (let i = 0; i < 3; i++) {
      state = addVersionEntry(
        state,
        {
          id: `v-${i}`,
          label: `Version ${i}`,
          note: '',
          authorId: 'owner-1',
          authorName: 'Owner',
          createdAt: now.toISOString(),
          checksum: contentChecksum(`doc-${i}`),
          sizeBytes: 100 + i,
          layerCount: 2,
          width: 64,
          height: 48,
        },
        2,
      );
    }
    expect(state.versions.map((v) => v.id)).toEqual(['v-1', 'v-2']);
    expect(contentChecksum('same')).toBe(contentChecksum('same'));
    expect(contentChecksum('same')).not.toBe(contentChecksum('different'));
  });

  test('sync status matrix and offline queue coalescing/flush', () => {
    const synced = '2026-12-27T10:00:00.000Z';
    expect(
      syncStatus({
        localUpdatedAt: synced,
        cloudUpdatedAt: synced,
        lastSyncedAt: synced,
        queuedOps: 0,
        offline: false,
      }).status,
    ).toBe('synced');
    expect(
      syncStatus({
        localUpdatedAt: '2026-12-27T11:00:00.000Z',
        cloudUpdatedAt: synced,
        lastSyncedAt: synced,
        queuedOps: 0,
        offline: false,
      }).status,
    ).toBe('ahead');
    expect(
      syncStatus({
        localUpdatedAt: synced,
        cloudUpdatedAt: '2026-12-27T11:00:00.000Z',
        lastSyncedAt: synced,
        queuedOps: 0,
        offline: false,
      }).status,
    ).toBe('behind');
    expect(
      syncStatus({
        localUpdatedAt: '2026-12-27T11:00:00.000Z',
        cloudUpdatedAt: '2026-12-27T11:30:00.000Z',
        lastSyncedAt: synced,
        queuedOps: 0,
        offline: false,
      }).status,
    ).toBe('conflict');
    expect(
      syncStatus({
        localUpdatedAt: null,
        cloudUpdatedAt: null,
        lastSyncedAt: null,
        queuedOps: 2,
        offline: true,
      }).status,
    ).toBe('offline');
    let state = queueOfflineOp(base(), {
      id: 'op-1',
      kind: 'brush',
      label: 'Stroke',
      target: 'layer-1',
      queuedAt: now.toISOString(),
    });
    state = queueOfflineOp(state, {
      id: 'op-2',
      kind: 'brush',
      label: 'Stroke (latest)',
      target: 'layer-1',
      queuedAt: now.toISOString(),
    });
    expect(state.sync.queuedOps).toHaveLength(1);
    const { flushed, state: after } = flushOfflineQueue(state, now);
    expect(flushed[0]?.label).toContain('latest');
    expect(after.sync).toMatchObject({
      offline: false,
      queuedOps: [],
      lastSyncedAt: now.toISOString(),
    });
  });

  test('shared libraries, team summary, font sync', () => {
    let state = shareLibrary(base(), {
      id: 'lib-1',
      name: 'Brand swatches',
      kind: 'swatches',
      ownerId: 'owner-1',
      visibility: 'team',
      sharedWith: [
        { email: 'Ana@Example.com', role: 'viewer' },
        { email: 'bad', role: 'viewer' },
      ],
      itemCount: 42,
      now,
    });
    state = upsertInvite(state, { id: 'inv-1', email: 'ana@example.com', role: 'commenter', now });
    const summary = teamWorkspaceSummary([state], { id: 'ana-1', email: 'ana@example.com' });
    expect(summary).toMatchObject({ pendingInvites: 1, libraries: 1, libraryItems: 42 });
    expect(
      documentFonts([{ text: { fontFamily: 'Inter' } }, { text: { fontFamily: 'Inter' } }, {}]),
    ).toEqual(['Inter']);
    expect(fontSyncStatus(['Inter', 'Missing Sans'], ['Inter'], ['Inter'])).toEqual([
      { family: 'Inter', available: true, activated: true, status: 'activated' },
      { family: 'Missing Sans', available: false, activated: false, status: 'missing' },
    ]);
  });

  test('stock search, watermark plan, licensing, responsive status', () => {
    expect(searchStock('mountain sunrise').map((a) => a.id)).toContain('alpine-dawn');
    expect(searchStock('', 'Texture')).toHaveLength(2);
    const asset = searchStock('alpine')[0];
    if (!asset) throw new Error('alpine stock asset missing');
    expect(stockWatermarkPlan(asset, false)).toMatchObject({
      watermark: true,
      licenseRequiredOnExport: true,
    });
    expect(stockWatermarkPlan(asset, true).watermark).toBe(false);
    let state = licenseStockAsset(base(), {
      id: 'lic-1',
      assetId: asset.id,
      licensedBy: 'owner-1',
      terms: asset.license,
      now,
    });
    state = licenseStockAsset(state, {
      id: 'lic-2',
      assetId: asset.id,
      licensedBy: 'owner-1',
      terms: asset.license,
      now,
    });
    expect(state.licenses).toHaveLength(1);
    expect(responsiveStatus(390, true)).toMatchObject({
      formFactor: 'phone',
      commentPins: true,
      offlineCache: true,
    });
    expect(responsiveStatus(1440).formFactor).toBe('desktop');
  });

  test('normalize repairs junk state', () => {
    const state = normalizeCollaborationState(
      {
        invites: [
          { id: 'i', email: 'bad', role: 'owner' },
          { id: 'j', email: 'A@B.co', role: 'editor', status: 'accepted' },
        ],
        links: [{ id: 'l', tokenHash: 'plaintext' }],
        comments: [{ id: 'c', body: 'hi @ana', x: 9, y: -1 }],
        activatedFonts: ['Inter', 'Inter', ''],
        sync: { queuedOps: [{ id: 'o', kind: 'brush' }] },
      },
      { documentId: 'doc-1', ownerId: 'owner-1' },
    );
    expect(state.invites).toHaveLength(1);
    expect(state.links).toHaveLength(0);
    expect(state.comments[0]).toMatchObject({ x: 1, y: 0, mentions: ['ana'] });
    expect(state.activatedFonts).toEqual(['Inter']);
    expect(state.sync.queuedOps).toHaveLength(1);
  });
});

describe('co-edit hardening (row 96)', () => {
  test('effectiveRole returns the highest accepted role, not the first', () => {
    let state = base();
    state = upsertInvite(state, { id: 'inv-v', email: 'ana@example.com', role: 'viewer', now });
    state = setInviteStatus(state, 'inv-v', 'accepted', { id: 'ana-1', name: 'Ana' }, now);
    // A second accepted invite (different email, same user id) as editor.
    state = {
      ...state,
      invites: [
        ...state.invites,
        {
          id: 'inv-e',
          email: 'ana@work.example',
          role: 'editor' as const,
          status: 'accepted' as const,
          userId: 'ana-1',
          displayName: 'Ana',
          createdAt: now.toISOString(),
          updatedAt: now.toISOString(),
          expiresAt: null,
        },
      ],
    };
    expect(effectiveRole(state, { id: 'ana-1', email: 'ana@example.com' })).toBe('editor');
    expect(effectiveRole(state, { id: 'nobody', email: 'ana@example.com' })).toBe('viewer');
  });

  test('junk lock TTL never yields an acquired-but-expired lock', () => {
    for (const ttl of [Number.NaN, -1, 0, 1]) {
      const { acquired, heldBy } = acquireLock(base(), { id: 'ana-1', name: 'Ana' }, now, ttl);
      expect(acquired).toBe(true);
      expect(Date.parse(heldBy?.expiresAt ?? '')).toBeGreaterThan(now.getTime());
    }
    const capped = acquireLock(base(), { id: 'ana-1', name: 'Ana' }, now, 10 ** 12);
    expect(Date.parse(capped.heldBy?.expiresAt ?? '') - now.getTime()).toBe(900_000);
  });

  test('future presence heartbeats are not active presence', () => {
    const state = upsertPresence(base(), {
      userId: 'ana-1',
      name: 'Ana',
      cursor: null,
      selectionLabel: null,
      layerId: null,
      now: new Date(now.getTime() + 3_600_000),
    });
    expect(activePresence(state, now)).toHaveLength(0);
    expect(activePresence(state, now, Number.NaN)).toHaveLength(0);
  });
});

describe('@mention notification delivery (row 64)', () => {
  const withParticipants = () => {
    let state = base();
    state = upsertInvite(state, { id: 'inv-ana', email: 'ana@example.com', role: 'editor', now });
    state = setInviteStatus(state, 'inv-ana', 'accepted', { id: 'ana-1', name: 'Ana Novak' }, now);
    state = upsertInvite(state, { id: 'inv-ben', email: 'ben@example.com', role: 'viewer', now });
    return state;
  };

  test('mentions resolve by email, local-part and name slug, once per person', () => {
    const state = withParticipants();
    expect(
      mentionRecipients(state, ['ana@example.com', 'ana', 'ana.novak', 'owner'], 'ben-1'),
    ).toEqual([
      { recipientId: 'owner-1', recipientEmail: 'owner@example.com' },
      { recipientId: 'ana-1', recipientEmail: 'ana@example.com' },
    ]);
    // Pending invitee Ben and the author are not reachable.
    expect(mentionRecipients(state, ['ben', 'ana'], 'ana-1')).toEqual([]);
  });

  test('comment + reply delivery lands in only the recipient inbox, idempotently', () => {
    let state = withParticipants();
    const first = deliverMentionNotifications(state, {
      commentId: 'c-1',
      authorId: 'ana-1',
      authorName: 'Ana Novak',
      body: 'Crop check please @owner',
      now,
    });
    expect(first.delivered).toHaveLength(1);
    expect(first.delivered[0]).toMatchObject({
      recipientId: 'owner-1',
      commentId: 'c-1',
      replyId: null,
      readAt: null,
    });
    state = first.state;
    const replay = deliverMentionNotifications(state, {
      commentId: 'c-1',
      authorId: 'ana-1',
      authorName: 'Ana Novak',
      body: 'Crop check please @owner',
      now,
    });
    expect(replay.delivered).toHaveLength(0);
    expect(replay.state.notifications).toHaveLength(1);

    const reply = deliverMentionNotifications(state, {
      commentId: 'c-1',
      replyId: 'r-1',
      authorId: 'owner-1',
      authorName: 'Owner',
      body: 'Done @ana.novak',
      now: new Date(now.getTime() + 60_000),
    });
    state = reply.state;
    expect(mentionInbox(state, { id: 'ana-1', email: 'ana@example.com' })).toMatchObject({
      unread: 1,
    });
    expect(mentionInbox(state, { id: 'ana-1' }).notifications[0]).toMatchObject({
      replyId: 'r-1',
      authorName: 'Owner',
      excerpt: 'Done @ana.novak',
    });
    expect(mentionInbox(state, { id: 'owner-1' }).unread).toBe(1);
    expect(mentionInbox(state, { id: 'ben-1', email: 'ben@example.com' }).notifications).toEqual(
      [],
    );
  });

  test('mark-read touches only own notifications and keeps first readAt', () => {
    let state = withParticipants();
    state = deliverMentionNotifications(state, {
      commentId: 'c-1',
      authorId: 'ana-1',
      authorName: 'Ana Novak',
      body: '@owner and @ana',
      now,
    }).state;
    // Ana mentioning herself delivers only to the owner.
    expect(state.notifications.map((n) => n.recipientId)).toEqual(['owner-1']);
    const readAt = new Date(now.getTime() + 120_000);
    const marked = markMentionNotificationsRead(state, { id: 'owner-1' }, undefined, readAt);
    expect(marked.marked).toBe(1);
    expect(mentionInbox(marked.state, { id: 'owner-1' }).unread).toBe(0);
    const again = markMentionNotificationsRead(
      marked.state,
      { id: 'owner-1' },
      undefined,
      new Date(readAt.getTime() + 60_000),
    );
    expect(again.marked).toBe(0);
    expect(again.state.notifications[0]?.readAt).toBe(readAt.toISOString());
  });

  test('legacy persisted state without notifications normalises to an empty inbox', () => {
    const legacy = { ...base(), notifications: undefined };
    const state = normalizeCollaborationState(JSON.parse(JSON.stringify(legacy)), {
      documentId: 'doc-1',
      ownerId: 'owner-1',
    });
    expect(state.notifications).toEqual([]);
    const junk = normalizeCollaborationState(
      {
        notifications: [
          { id: 'n-1' },
          null,
          {
            id: 'n-2',
            recipientId: 'ana-1',
            commentId: 'c-1',
            recipientEmail: 'ANA@example.com',
            excerpt: 'hi @ana',
          },
        ],
      },
      { documentId: 'doc-1', ownerId: 'owner-1' },
    );
    expect(junk.notifications).toHaveLength(1);
    expect(junk.notifications[0]).toMatchObject({
      id: 'n-2',
      recipientEmail: 'ana@example.com',
      readAt: null,
    });
  });
});
