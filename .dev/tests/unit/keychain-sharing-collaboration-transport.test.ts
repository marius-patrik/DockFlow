import { describe, expect, test } from 'bun:test';
import { applyOps } from '../../../packages/client/src/lib/document/apply-ops';
import { diffTextOps } from '../../../packages/client/src/lib/document/diff-text-ops';
import { parseCollaborationClientMessage } from '../../../packages/client/src/lib/document/parse-collaboration-client-message';
import { buildKeychainShareLink } from '../../../packages/client/src/lib/keychain-sharing/build-keychain-share-link';
import { keychainShareStatus } from '../../../packages/client/src/lib/keychain-sharing/keychain-share-status';
import { openKeychainShare } from '../../../packages/client/src/lib/keychain-sharing/open-keychain-share';
import { parseKeychainShareLink } from '../../../packages/client/src/lib/keychain-sharing/parse-keychain-share-link';
import { resolveShareLimits } from '../../../packages/client/src/lib/keychain-sharing/resolve-share-limits';
import { sealKeychainShare } from '../../../packages/client/src/lib/keychain-sharing/seal-keychain-share';
import { sharedItemView } from '../../../packages/client/src/lib/keychain-sharing/shared-item-view';
import { collaborationRoomStats } from '../../../packages/server/src/document-collaboration/collaboration-room-stats';
import { collaborationSocketData } from '../../../packages/server/src/document-collaboration/collaboration-socket-data';
import { documentCollaborationHandlers } from '../../../packages/server/src/document-collaboration/room-hub';

describe('keychain sharing with expiry (row 79)', () => {
  test('seal -> link -> open round-trips; key stays in the fragment', () => {
    const sealed = sealKeychainShare(JSON.stringify({ password: 'hunter2' }), 'item-1');
    const link = buildKeychainShareLink('https://dockflow.example', sealed);
    expect(link).toContain('/#keychain-share=');
    const parsed = parseKeychainShareLink(new URL(link).hash);
    expect(parsed?.token).toBe(sealed.token);
    expect(openKeychainShare(sealed.encryptedPayload, parsed?.shareKey ?? '', 'item-1')).toBe(
      JSON.stringify({ password: 'hunter2' }),
    );
    expect(() => openKeychainShare(sealed.encryptedPayload, sealed.shareKey, 'item-2')).toThrow();
  });

  test('recipient view carries username/urls with the secret; legacy bare payload opens', () => {
    const view = sharedItemView(
      JSON.stringify({
        title: 'Example',
        username: 'alice',
        urls: ['https://example.com'],
        type: 'login',
        payload: { password: 'hunter2', notes: '', totp: { secret: 'JBSWY3DP' } },
      }),
    );
    expect(view.title).toBe('Example');
    expect(view.username).toBe('alice');
    expect(view.urls).toEqual(['https://example.com']);
    expect(view.fields).toContainEqual({ label: 'password', value: 'hunter2', secret: true });
    expect(view.fields).toContainEqual({ label: 'totpSecret', value: 'JBSWY3DP', secret: true });
    const legacy = sharedItemView(JSON.stringify({ password: 'old', notes: 'n' }));
    expect(legacy.username).toBeNull();
    expect(legacy.fields.map((field) => field.label)).toEqual(['password', 'notes']);
    const passkey = sharedItemView(
      JSON.stringify({ payload: { userName: 'alice', privateKeyJwk: { kty: 'EC' } } }),
    );
    expect(passkey.fields.map((field) => field.label)).toEqual(['userName']);
  });

  test('status: active, expired, revoked, burned', () => {
    const base = {
      expiresAt: new Date(10_000).toISOString(),
      maxViews: 2,
      viewCount: 1,
      revokedAt: null,
    };
    expect(keychainShareStatus(base, 5_000)).toBe('active');
    expect(keychainShareStatus(base, 10_000)).toBe('expired');
    expect(keychainShareStatus({ ...base, revokedAt: new Date(1).toISOString() }, 5_000)).toBe(
      'revoked',
    );
    expect(keychainShareStatus({ ...base, viewCount: 2 }, 5_000)).toBe('burned');
  });

  test('limits resolve overrides over configurable defaults, clamped', () => {
    const limits = resolveShareLimits({
      defaultExpiryHours: 24,
      defaultMaxViews: 0,
      now: 0,
    });
    expect(limits.expiresAt.getTime()).toBe(24 * 3_600_000);
    expect(limits.maxViews).toBe(0);
    const overridden = resolveShareLimits({
      expiryHours: 999_999,
      maxViews: 3,
      defaultExpiryHours: 24,
      defaultMaxViews: 0,
      now: 0,
    });
    expect(overridden.expiresAt.getTime()).toBe(8760 * 3_600_000);
    expect(overridden.maxViews).toBe(3);
  });
});

function fakeSocket(documentId: string, userId: string, name: string) {
  const frames: Record<string, unknown>[] = [];
  return {
    data: collaborationSocketData(documentId, userId, name),
    frames,
    send(data: string) {
      frames.push(JSON.parse(data) as Record<string, unknown>);
    },
  };
}

describe('document collaboration transport (row 81)', () => {
  test('two clients: presence, OT op broadcast, ack, locks, leave', () => {
    const ada = fakeSocket('doc-1', 'ada', 'Ada');
    const ben = fakeSocket('doc-1', 'ben', 'Ben');
    documentCollaborationHandlers.open(ada);
    documentCollaborationHandlers.open(ben);
    expect(ada.frames[0]?.type).toBe('welcome');
    // Ben's join broadcast presence to Ada.
    expect(ada.frames.some((frame) => frame.type === 'presence')).toBe(true);

    // Concurrent inserts at the same position from the same base revision
    // converge: Ben's op transforms over Ada's landed op.
    documentCollaborationHandlers.message(
      ada,
      JSON.stringify({
        type: 'op',
        baseRevision: 0,
        op: { kind: 'insert', authorId: 'ada', seq: 1, pos: 0, text: 'Hello ' },
      }),
    );
    documentCollaborationHandlers.message(
      ben,
      JSON.stringify({
        type: 'op',
        baseRevision: 0,
        op: { kind: 'insert', authorId: 'ben', seq: 1, pos: 0, text: 'world' },
      }),
    );
    const benOpAtAda = ada.frames.find((frame) => frame.type === 'op');
    expect(benOpAtAda?.revision).toBe(2);
    const adaOpAtBen = ben.frames.find((frame) => frame.type === 'op');
    const text = applyOps('', [adaOpAtBen?.op as never, benOpAtAda?.op as never]);
    expect(text).toBe('Hello world');
    expect(ada.frames.some((frame) => frame.type === 'ack' && frame.revision === 1)).toBe(true);
    expect(collaborationRoomStats().revisions['doc-1']).toBe(2);

    documentCollaborationHandlers.message(ada, JSON.stringify({ type: 'lock', key: 'body:p1' }));
    documentCollaborationHandlers.message(ben, JSON.stringify({ type: 'lock', key: 'body:p1' }));
    expect(ben.frames.some((frame) => frame.type === 'lock-denied')).toBe(true);

    documentCollaborationHandlers.message(
      ben,
      JSON.stringify({
        type: 'presence',
        caret: 5,
        selectionFrom: 5,
        selectionTo: 9,
        region: 'body',
      }),
    );
    const presence = ada.frames.filter((frame) => frame.type === 'presence').at(-1);
    expect(JSON.stringify(presence)).toContain('"caret":5');

    documentCollaborationHandlers.close(ada);
    documentCollaborationHandlers.close(ben);
    expect(collaborationRoomStats().rooms).toBe(0);
  });

  test('frame parsing is junk-tolerant and diff ops rebuild the text', () => {
    expect(parseCollaborationClientMessage('not json')).toBeNull();
    expect(parseCollaborationClientMessage('{"type":"op","baseRevision":0,"op":{}}')).toBeNull();
    expect(parseCollaborationClientMessage('{"type":"ping"}')).toEqual({ type: 'ping' });
    const ops = diffTextOps('hello world', 'hello brave world', 'ada', 1);
    expect(applyOps('hello world', ops)).toBe('hello brave world');
    expect(diffTextOps('same', 'same', 'ada', 1)).toEqual([]);
  });
});
