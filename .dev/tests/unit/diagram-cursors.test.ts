import { describe, expect, test } from 'bun:test';
import {
  type DiagramCursor,
  diagramCursorColor,
  diagramCursorInitials,
} from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor';
import { leaveDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/leave-diagram-cursor-message';
import { parseDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/parse-diagram-cursor-message';
import {
  pruneDiagramCursors,
  upsertDiagramCursor,
} from '@dockflow/plugin-diagram/functions/diagram-cursors/upsert-diagram-cursor';

function cursor(overrides: Partial<DiagramCursor> = {}): DiagramCursor {
  return {
    peerId: 'peer-a',
    name: 'Ada Lovelace',
    documentKey: 'doc-1',
    x: 10,
    y: 20,
    updatedAt: 1000,
    ...overrides,
  };
}

describe('diagram cursor messages (PLAN 56)', () => {
  test('a well-formed cursor message parses with the name capped', () => {
    const parsed = parseDiagramCursorMessage({
      kind: 'cursor',
      ...cursor({ name: 'x'.repeat(120) }),
    });
    expect(parsed?.peerId).toBe('peer-a');
    expect(parsed?.name.length).toBe(80);
    expect(parsed?.x).toBe(10);
  });

  test('malformed presence is refused by name of the check', () => {
    expect(parseDiagramCursorMessage(null)).toBeNull();
    expect(parseDiagramCursorMessage({ kind: 'teleport', ...cursor() })).toBeNull();
    expect(parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ peerId: '  ' }) })).toBeNull();
    expect(
      parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ documentKey: '' }) }),
    ).toBeNull();
    expect(parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ x: Number.NaN }) })).toBeNull();
    expect(
      parseDiagramCursorMessage({
        kind: 'leave',
        ...cursor({ updatedAt: Number.POSITIVE_INFINITY }),
      }),
    ).toBeNull();
  });

  test('upsert keeps same-document peers, drops self, other documents and stale peers', () => {
    const options = { selfPeerId: 'me', documentKey: 'doc-1', now: 2000, staleMs: 5000 };
    const visible = upsertDiagramCursor(
      [
        cursor({ peerId: 'me' }),
        cursor({ peerId: 'peer-old', updatedAt: -10000 }),
        cursor({ peerId: 'peer-elsewhere', documentKey: 'doc-2' }),
        cursor({ peerId: 'peer-b', x: 1 }),
      ],
      cursor({ peerId: 'peer-a', x: 42 }),
      options,
    );
    expect(visible.map((entry) => entry.peerId)).toEqual(['peer-a', 'peer-b']);
    expect(visible[0]?.x).toBe(42);
  });

  test('a stale or self update removes the peer instead of showing it', () => {
    const options = { selfPeerId: 'me', documentKey: 'doc-1', now: 2000, staleMs: 5000 };
    expect(upsertDiagramCursor([cursor()], cursor({ updatedAt: -10000 }), options)).toEqual([]);
    expect(upsertDiagramCursor([], cursor({ peerId: 'me' }), options)).toEqual([]);
    expect(
      pruneDiagramCursors([cursor(), cursor({ peerId: 'peer-b', updatedAt: 0 })], 2000, 5000)
        .length,
    ).toBe(2);
    expect(pruneDiagramCursors([cursor()], 7000, 5000)).toEqual([]);
  });

  test('leave frame round-trips through the parser with the peer identity', () => {
    const leave = leaveDiagramCursorMessage({
      peerId: 'peer-a',
      name: 'Ada Lovelace',
      documentKey: 'doc-1',
      updatedAt: 3000,
    });
    expect(leave.kind).toBe('leave');
    expect(parseDiagramCursorMessage(leave)).toEqual({
      peerId: 'peer-a',
      name: 'Ada Lovelace',
      documentKey: 'doc-1',
      x: 0,
      y: 0,
      updatedAt: 3000,
    });
  });

  test('colour is stable per peer and initials take whole code points', () => {
    expect(diagramCursorColor('peer-a')).toBe(diagramCursorColor('peer-a'));
    expect(diagramCursorInitials('Ada Lovelace Byron')).toBe('AL');
    expect(diagramCursorInitials('  ')).toBe('?');
    expect(diagramCursorInitials('\u{1F600} Smile')).toBe('\u{1F600}S');
  });
});

describe('diagram cursor server relay (PLAN 56)', () => {
  test('relays cursor frames to room peers with the session name, never the sender', async () => {
    const { diagramCursorHandlers, diagramCursorRelayStats, diagramCursorSocketData } =
      await import('../../../packages/server/src/diagram-cursors/relay-hub');
    const sentA: string[] = [];
    const sentB: string[] = [];
    const a = {
      data: diagramCursorSocketData('doc-relay', 'user-a', 'Ada'),
      send: (frame: string) => sentA.push(frame),
    };
    const b = {
      data: diagramCursorSocketData('doc-relay', 'user-b', 'Ben'),
      send: (frame: string) => sentB.push(frame),
    };
    diagramCursorHandlers.open(a);
    diagramCursorHandlers.open(b);
    expect(diagramCursorRelayStats().sockets['doc-relay']).toBe(2);

    // A frame claiming another name/document/peer cannot impersonate:
    // name is restamped from the session, other documents drop, and
    // the socket stays bound to its first peerId.
    diagramCursorHandlers.message(
      a,
      JSON.stringify({ kind: 'cursor', ...cursor({ documentKey: 'doc-relay', name: 'Mallory' }) }),
    );
    expect(sentA).toEqual([]);
    expect(sentB.length).toBe(1);
    const relayed = JSON.parse(sentB[0] as string) as Record<string, unknown>;
    expect(relayed.kind).toBe('cursor');
    expect(relayed.name).toBe('Ada');
    expect(relayed.peerId).toBe('peer-a');
    expect(typeof relayed.updatedAt).toBe('number');

    diagramCursorHandlers.message(
      a,
      JSON.stringify({ kind: 'cursor', ...cursor({ documentKey: 'other-doc' }) }),
    );
    diagramCursorHandlers.message(
      a,
      JSON.stringify({ kind: 'leave', ...cursor({ documentKey: 'doc-relay', peerId: 'peer-b' }) }),
    );
    diagramCursorHandlers.message(a, 'not json');
    expect(sentB.length).toBe(1);

    // Closing broadcasts leave for the bound peer and drops the room.
    diagramCursorHandlers.close(a);
    expect(sentB.length).toBe(2);
    expect((JSON.parse(sentB[1] as string) as Record<string, unknown>).kind).toBe('leave');
    diagramCursorHandlers.close(b);
    expect(diagramCursorRelayStats().sockets['doc-relay']).toBeUndefined();
  });

  test('client relay transport sends when open and parses inbound frames', async () => {
    const { connectDiagramCursorRelay } = await import(
      '@dockflow/plugin-diagram/functions/diagram-cursors/connect-diagram-cursor-relay'
    );
    const sent: string[] = [];
    const received: Array<[string, DiagramCursor]> = [];
    let url = '';
    const fake = {
      readyState: 1,
      onopen: null as null | (() => void),
      onmessage: null as null | ((event: { data: string }) => void),
      onclose: null as null | (() => void),
      onerror: null as null | (() => void),
      send: (frame: string) => sent.push(frame),
      close: () => {},
    };
    (globalThis as Record<string, unknown>).window = {
      location: { origin: 'http://localhost:5173' },
    };
    const relay = connectDiagramCursorRelay({
      documentKey: 'doc 1',
      onCursor: (kind, entry) => received.push([kind, entry]),
      socketFactory: (target) => {
        url = target;
        return fake as unknown as WebSocket;
      },
    });
    expect(url).toContain('/api/diagram/cursors/ws?documentKey=doc%201');
    relay.send('cursor', cursor());
    expect(sent.length).toBe(1);
    expect((JSON.parse(sent[0] as string) as Record<string, unknown>).kind).toBe('cursor');
    fake.onmessage?.({ data: JSON.stringify({ kind: 'leave', ...cursor() }) });
    fake.onmessage?.({ data: 'junk' });
    expect(received.length).toBe(1);
    expect(received[0]?.[0]).toBe('leave');
    relay.close();
    delete (globalThis as Record<string, unknown>).window;
  });
});
