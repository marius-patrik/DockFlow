import { describe, expect, test } from 'bun:test';
import type { DiagramCursor } from '../../../packages/client/src/lib/diagram-cursors/diagram-cursor';
import { diagramCursorColor } from '../../../packages/client/src/lib/diagram-cursors/diagram-cursor-color';
import { diagramCursorInitials } from '../../../packages/client/src/lib/diagram-cursors/diagram-cursor-initials';
import { leaveDiagramCursorMessage } from '../../../packages/client/src/lib/diagram-cursors/leave-diagram-cursor-message';
import { parseDiagramCursorMessage } from '../../../packages/client/src/lib/diagram-cursors/parse-diagram-cursor-message';
import { pruneDiagramCursors } from '../../../packages/client/src/lib/diagram-cursors/prune-diagram-cursors';
import { upsertDiagramCursor } from '../../../packages/client/src/lib/diagram-cursors/upsert-diagram-cursor';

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

describe('diagram cursor hardening (PLAN row 22)', () => {
  test('future-dated peers beyond the stale window never stick', () => {
    const options = { selfPeerId: 'me', documentKey: 'doc-1', now: 2000, staleMs: 5000 };
    // Clock skew inside the window still shows; beyond it is refused
    // and pruned, instead of surviving every stale sweep forever.
    expect(upsertDiagramCursor([], cursor({ updatedAt: 6000 }), options).length).toBe(1);
    expect(upsertDiagramCursor([], cursor({ updatedAt: 7001 }), options)).toEqual([]);
    expect(
      upsertDiagramCursor(
        [cursor({ updatedAt: 999_999 })],
        cursor({ peerId: 'peer-b' }),
        options,
      ).map((entry) => entry.peerId),
    ).toEqual(['peer-b']);
    expect(pruneDiagramCursors([cursor({ updatedAt: 999_999 })], 2000, 5000)).toEqual([]);
    expect(pruneDiagramCursors([cursor({ updatedAt: 7000 })], 2000, 5000).length).toBe(1);
  });

  test('oversized peerId/documentKey frames are refused, at-cap frames parse', () => {
    expect(
      parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ peerId: 'p'.repeat(129) }) }),
    ).toBeNull();
    expect(
      parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ peerId: 'p'.repeat(128) }) })?.peerId
        .length,
    ).toBe(128);
    expect(
      parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ documentKey: 'd'.repeat(513) }) }),
    ).toBeNull();
    expect(
      parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ documentKey: 'd'.repeat(512) }) })
        ?.documentKey.length,
    ).toBe(512);
  });

  test('relay rate-caps cursors, always passes leave, drops oversized frames', async () => {
    const { diagramCursorHandlers, diagramCursorRelayStats, diagramCursorSocketData } =
      await import('../../../packages/server/src/diagram-cursors/relay-hub');
    // Socket data must not truncate the room key into another document.
    expect(diagramCursorSocketData('d'.repeat(600), 'u', 'Ada').documentKey.length).toBe(600);
    const sentB: string[] = [];
    const a = {
      data: diagramCursorSocketData('doc-rate', 'user-a', 'Ada'),
      send: () => {},
    };
    const b = {
      data: diagramCursorSocketData('doc-rate', 'user-b', 'Ben'),
      send: (frame: string) => sentB.push(frame),
    };
    diagramCursorHandlers.open(a);
    diagramCursorHandlers.open(b);
    const frame = (kind: string, overrides: Partial<DiagramCursor> = {}) =>
      JSON.stringify({ kind, ...cursor({ documentKey: 'doc-rate', ...overrides }) });
    diagramCursorHandlers.message(a, frame('cursor'));
    diagramCursorHandlers.message(a, frame('cursor', { x: 99 })); // inside 15ms cap
    expect(sentB.length).toBe(1);
    diagramCursorHandlers.message(a, frame('leave')); // leave always passes
    expect(sentB.length).toBe(2);
    expect((JSON.parse(sentB[1] as string) as Record<string, unknown>).kind).toBe('leave');
    // Oversized raw frame and overlong peerId drop without closing the room.
    diagramCursorHandlers.message(a, 'x'.repeat(4097));
    diagramCursorHandlers.message(a, frame('leave', { peerId: 'p'.repeat(129) }));
    expect(sentB.length).toBe(2);
    diagramCursorHandlers.close(a);
    diagramCursorHandlers.close(b);
    expect(diagramCursorRelayStats().sockets['doc-rate']).toBeUndefined();
  });

  test('client relay reconnects with backoff once, and close stops reconnect', async () => {
    const { connectDiagramCursorRelay } = await import(
      '@dockflow/plugin-diagram/functions/diagram-cursors/connect-diagram-cursor-relay'
    );
    const timers: Array<{ fn: () => void; ms: number }> = [];
    const realSetTimeout = globalThis.setTimeout;
    const realClearTimeout = globalThis.clearTimeout;
    (globalThis as Record<string, unknown>).window = {
      location: { origin: 'http://localhost:5173' },
    };
    globalThis.setTimeout = ((fn: () => void, ms: number) => {
      timers.push({ fn, ms });
      return timers.length;
    }) as typeof setTimeout;
    globalThis.clearTimeout = (() => {}) as typeof clearTimeout;
    try {
      const sockets: Array<Record<string, unknown>> = [];
      const relay = connectDiagramCursorRelay({
        documentKey: 'doc-reconnect',
        onCursor: () => {},
        socketFactory: () => {
          const fake: Record<string, unknown> = {
            readyState: 1,
            onopen: null,
            onmessage: null,
            onclose: null,
            onerror: null,
            send: () => {},
            close: () => {},
          };
          sockets.push(fake);
          return fake as unknown as WebSocket;
        },
      });
      expect(sockets.length).toBe(1);
      const first = sockets[0] as { onclose: () => void };
      first.onclose();
      first.onclose(); // duplicate close must not schedule a second timer
      expect(timers.length).toBe(1);
      expect(timers[0]?.ms).toBe(2000);
      timers[0]?.fn();
      expect(sockets.length).toBe(2);
      // Stale socket closing after replacement schedules nothing.
      first.onclose();
      expect(timers.length).toBe(1);
      // Backoff grows on the next drop, then close() stops reconnecting.
      (sockets[1] as { onclose: () => void }).onclose();
      expect(timers.length).toBe(2);
      expect(timers[1]?.ms).toBe(4000);
      relay.close();
      timers[1]?.fn();
      expect(sockets.length).toBe(2);
    } finally {
      globalThis.setTimeout = realSetTimeout;
      globalThis.clearTimeout = realClearTimeout;
      delete (globalThis as Record<string, unknown>).window;
    }
  });
});
