import { describe, expect, test } from 'bun:test';
import { acquireLock } from '../../../packages/client/src/lib/document/acquire-lock';
import { activityFor } from '../../../packages/client/src/lib/document/activity-for';
import { appendActivity } from '../../../packages/client/src/lib/document/append-activity';
import { applyCommentSync } from '../../../packages/client/src/lib/document/apply-comment-sync';
import { applyOps } from '../../../packages/client/src/lib/document/apply-ops';
import { blockAuthor } from '../../../packages/client/src/lib/document/block-author';
import { canEditBlock } from '../../../packages/client/src/lib/document/can-edit-block';
import { canEditDocument } from '../../../packages/client/src/lib/document/can-edit-document';
import { canPerform } from '../../../packages/client/src/lib/document/can-perform';
import {
  COLLABORATION_STATUS,
  type EditOp,
} from '../../../packages/client/src/lib/document/collaboration';
import { authorColour } from '../../../packages/client/src/lib/document/collaboration-author-colour';
import { defaultShareLink } from '../../../packages/client/src/lib/document/default-share-link';
import { enqueueOffline } from '../../../packages/client/src/lib/document/enqueue-offline';
import { followAuthor } from '../../../packages/client/src/lib/document/follow-author';
import { heartbeat } from '../../../packages/client/src/lib/document/heartbeat';
import { joinPresence } from '../../../packages/client/src/lib/document/join-presence';
import { leavePresence } from '../../../packages/client/src/lib/document/leave-presence';
import { lockKey } from '../../../packages/client/src/lib/document/lock-key';
import { makeAuthor } from '../../../packages/client/src/lib/document/make-author';
import { mentionNotifications } from '../../../packages/client/src/lib/document/mention-notifications';
import { mergeOfflineQueue } from '../../../packages/client/src/lib/document/merge-offline-queue';
import { ownUndoOp } from '../../../packages/client/src/lib/document/own-undo-op';
import { prunePresence } from '../../../packages/client/src/lib/document/prune-presence';
import { releaseLock } from '../../../packages/client/src/lib/document/release-lock';
import { remoteCaretFlags } from '../../../packages/client/src/lib/document/remote-caret-flags';
import { revisionsByAuthor } from '../../../packages/client/src/lib/document/revisions-by-author';
import { shareLinkStatus } from '../../../packages/client/src/lib/document/share-link-status';
import { transformOp } from '../../../packages/client/src/lib/document/transform-op';

const ada = makeAuthor('ada', 'Ada');
const ben = makeAuthor('ben', 'Ben');

describe('document collaboration §21', () => {
  test('author colours deterministic from palette', () => {
    expect(authorColour('ada')).toBe(authorColour('ada'));
    expect(ada.colour).toBe(authorColour('ada'));
    expect(makeAuthor('x', '  ').name).toBe('Anonymous');
  });

  test('presence join/heartbeat/prune/leave', () => {
    let sessions = joinPresence([], ada, 1000);
    sessions = joinPresence(sessions, ben, 1000, 'viewing');
    sessions = heartbeat(sessions, 'ada', { caret: 42, region: 'table' }, 2000);
    expect(sessions.find((s) => s.author.id === 'ada')?.caret).toBe(42);
    expect(prunePresence(sessions, 2000 + 30_001).map((s) => s.author.id)).toEqual([]);
    expect(leavePresence(sessions, 'ben')).toHaveLength(1);
    // rejoin replaces, never duplicates
    expect(joinPresence(sessions, ada, 3000)).toHaveLength(2);
  });

  test('remote caret flags exclude self and clamp', () => {
    let sessions = joinPresence([], ada, 0);
    sessions = joinPresence(sessions, ben, 0);
    sessions = heartbeat(sessions, 'ben', { caret: 999, selectionFrom: 50, selectionTo: 10 }, 1);
    const flags = remoteCaretFlags(sessions, 'ada', 100);
    expect(flags).toHaveLength(1);
    expect(flags[0]).toMatchObject({ name: 'Ben', caret: 100, selectionFrom: 10, selectionTo: 50 });
  });

  test('follow author validates target', () => {
    let sessions = joinPresence(joinPresence([], ada, 0), ben, 0);
    sessions = followAuthor(sessions, 'ada', 'ben');
    expect(sessions.find((s) => s.author.id === 'ada')?.following).toBe('ben');
    expect(followAuthor(sessions, 'ada', 'ada')).toEqual(sessions);
    expect(followAuthor(sessions, 'ada', 'ghost')).toEqual(sessions);
    expect(followAuthor(sessions, 'ada', null)[0]?.following).toBeNull();
  });

  test('OT insert/insert converges regardless of order', () => {
    const a: EditOp = { kind: 'insert', authorId: 'ada', seq: 1, pos: 5, text: 'A' };
    const b: EditOp = { kind: 'insert', authorId: 'ben', seq: 1, pos: 5, text: 'B' };
    const base = 'hello world';
    expect(applyOps(base, [a, transformOp(b, a)])).toBe(applyOps(base, [b, transformOp(a, b)]));
  });

  test('OT insert vs delete and delete vs delete', () => {
    const del: EditOp = { kind: 'delete', authorId: 'ada', seq: 1, pos: 2, length: 3 };
    const ins: EditOp = { kind: 'insert', authorId: 'ben', seq: 1, pos: 8, text: 'X' };
    expect(transformOp(ins, del).pos).toBe(5);
    const inside: EditOp = { kind: 'insert', authorId: 'ben', seq: 2, pos: 3, text: 'X' };
    expect(transformOp(inside, del).pos).toBe(2);
    const overlap: EditOp = { kind: 'delete', authorId: 'ben', seq: 3, pos: 4, length: 4 };
    expect(transformOp(overlap, del)).toMatchObject({ pos: 2, length: 3 });
  });

  test('paragraph/range locks incl. regions, expiry, release', () => {
    const key = lockKey('header', 'p1');
    const first = acquireLock([], key, ada, 0);
    expect(first.granted).toBe(true);
    const second = acquireLock(first.locks, key, ben, 1000);
    expect(second.granted).toBe(false);
    expect(second.holder?.authorName).toBe('Ada');
    expect(canEditBlock(first.locks, key, 'ben', 1000)).toBe(false);
    expect(canEditBlock(first.locks, key, 'ada', 1000)).toBe(true);
    // expired lock frees the block
    expect(blockAuthor(first.locks, key, 61_000)).toBeNull();
    expect(acquireLock(first.locks, key, ben, 61_000).granted).toBe(true);
    // only holder releases
    expect(releaseLock(first.locks, key, 'ben')).toHaveLength(1);
    expect(releaseLock(first.locks, key, 'ada')).toHaveLength(0);
  });

  test('exclusive check-out', () => {
    expect(canEditDocument(null, 'ada')).toBe(true);
    const checkout = { authorId: 'ada', authorName: 'Ada', checkedOutAt: 0 };
    expect(canEditDocument(checkout, 'ada')).toBe(true);
    expect(canEditDocument(checkout, 'ben')).toBe(false);
  });

  test('share permissions: role, expiry, password, guest, no reshare', () => {
    const link = { ...defaultShareLink(), role: 'comment' as const };
    expect(canPerform(link, 'comment', 0)).toBe(true);
    expect(canPerform(link, 'edit', 0)).toBe(false);
    expect(canPerform({ ...link, role: 'edit' }, 'edit', 0)).toBe(true);
    expect(canPerform({ ...link, role: 'edit' }, 'share', 0)).toBe(false);
    expect(canPerform({ ...link, expiresAt: 10 }, 'view', 11)).toBe(false);
    expect(shareLinkStatus({ ...link, expiresAt: 10 }, 11)).toBe('expired');
    const locked = { ...link, passwordVerifier: 'hash' };
    expect(shareLinkStatus(locked, 0)).toBe('password-required');
    expect(canPerform(locked, 'view', 0)).toBe(false);
    expect(canPerform(locked, 'view', 0, { passwordVerified: true })).toBe(true);
    expect(canPerform(link, 'view', 0, { isGuest: true })).toBe(false);
    expect(canPerform({ ...link, guestAllowed: true }, 'view', 0, { isGuest: true })).toBe(true);
  });

  test('mentions notify + assign; resolve sync last-writer-wins idempotent', () => {
    const notes = mentionNotifications('c1', 'hi @ada and @ben.smith, @ada again', 5);
    expect(notes.map((n) => n.mentioned)).toEqual(['ada', 'ben.smith']);
    expect(notes.every((n) => n.assignedTask)).toBe(true);
    let states = applyCommentSync([], {
      id: 'c1',
      resolved: true,
      resolvedBy: 'ada',
      updatedAt: 10,
    });
    states = applyCommentSync(states, {
      id: 'c1',
      resolved: false,
      resolvedBy: null,
      updatedAt: 9,
    });
    expect(states[0]?.resolved).toBe(true);
    states = applyCommentSync(states, {
      id: 'c1',
      resolved: true,
      resolvedBy: 'ada',
      updatedAt: 10,
    });
    expect(states).toHaveLength(1);
  });

  test('track changes grouped per author with colours', () => {
    const groups = revisionsByAuthor([
      { author: 'ada', kind: 'insert' },
      { author: 'ben', kind: 'delete' },
      { author: 'ada', kind: 'format' },
    ]);
    expect(groups[0]).toMatchObject({ author: 'ada', count: 2 });
    expect(groups[0]?.colour).toBe(authorColour('ada'));
  });

  test('offline queue merges over landed ops, conflicts surface', () => {
    let queue = enqueueOffline(
      { ops: [] },
      { kind: 'insert', authorId: 'ada', seq: 1, pos: 5, text: 'A' },
    );
    queue = enqueueOffline(queue, { kind: 'delete', authorId: 'ada', seq: 2, pos: 0, length: 2 });
    const landed: EditOp[] = [{ kind: 'delete', authorId: 'ben', seq: 1, pos: 0, length: 2 }];
    const { merged, conflicts } = mergeOfflineQueue(queue, landed);
    expect(merged).toHaveLength(1);
    expect(merged[0]?.pos).toBe(3);
    expect(conflicts).toHaveLength(1);
  });

  test('undo isolated to own changes', () => {
    const history: EditOp[] = [
      { kind: 'insert', authorId: 'ada', seq: 1, pos: 0, text: 'hello' },
      { kind: 'insert', authorId: 'ben', seq: 1, pos: 5, text: ' world' },
    ];
    const undo = ownUndoOp(history, 'ada');
    expect(undo).toMatchObject({ kind: 'delete', authorId: 'ada', pos: 0, length: 5 });
    expect(ownUndoOp(history, 'ghost')).toBeNull();
  });

  test('activity feed capped and filtered newest-first', () => {
    let feed = appendActivity([], {
      kind: 'join',
      authorId: 'ada',
      authorName: 'Ada',
      detail: '',
      at: 1,
    });
    feed = appendActivity(feed, {
      kind: 'share',
      authorId: 'ada',
      authorName: 'Ada',
      detail: 'edit link',
      at: 2,
    });
    expect(activityFor(feed)[0]?.kind).toBe('share');
    expect(activityFor(feed, 'join')).toHaveLength(1);
  });

  test('honest status for unhosted surfaces', () => {
    expect(COLLABORATION_STATUS.agentMeeting).toContain('No Teams-equivalent');
    expect(COLLABORATION_STATUS.guestLink).toContain('not exposed');
  });
});
