import { describe, expect, test } from 'bun:test';
import type { DiagramCursor } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor';
import { diagramCursorColor } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor-color';
import { diagramCursorHeartbeatMs } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor-heartbeat-ms';
import { diagramCursorInitials } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor-initials';
import { createDiagramCursorPresence } from '@dockflow/plugin-diagram/functions/diagram-cursors/diagram-cursor-presence';
import { leaveDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/leave-diagram-cursor-message';
import { parseDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/parse-diagram-cursor-message';
import { pruneDiagramCursors } from '@dockflow/plugin-diagram/functions/diagram-cursors/prune-diagram-cursors';
import { upsertDiagramCursor } from '@dockflow/plugin-diagram/functions/diagram-cursors/upsert-diagram-cursor';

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

describe('diagram cursor presence heartbeat/pagehide (PLAN 25)', () => {
  test('heartbeat cadence is half the stale window, capped and floored', () => {
    expect(diagramCursorHeartbeatMs(2000)).toBe(1000);
    expect(diagramCursorHeartbeatMs(5000)).toBe(1000);
    expect(diagramCursorHeartbeatMs(60_000)).toBe(1000);
    expect(diagramCursorHeartbeatMs(1500)).toBe(750);
    expect(diagramCursorHeartbeatMs(300)).toBe(250);
    expect(diagramCursorHeartbeatMs(0)).toBe(1000);
    expect(diagramCursorHeartbeatMs(Number.NaN)).toBe(1000);
  });

  test('a stationary cursor heartbeats its last position with a fresh stamp', () => {
    const presence = createDiagramCursorPresence();
    expect(presence.heartbeat(1000, 5000)).toBeNull();
    const moved = presence.move(cursor({ x: 42, y: 7, updatedAt: 1000 }));
    expect(moved).toEqual({ kind: 'cursor', ...cursor({ x: 42, y: 7, updatedAt: 1000 }) });
    // No beat before the cadence elapses, then the same position re-announces.
    expect(presence.heartbeat(1999, 5000)).toBeNull();
    expect(presence.heartbeat(2000, 5000)).toEqual({
      kind: 'cursor',
      ...cursor({ x: 42, y: 7, updatedAt: 2000 }),
    });
    expect(presence.heartbeat(2500, 5000)).toBeNull();
    // A forced beat (tab visible again) sends at once and resets the clock.
    expect(presence.heartbeat(2600, 5000, true)?.updatedAt).toBe(2600);
    expect(presence.heartbeat(3599, 5000)).toBeNull();
    expect(presence.heartbeat(3600, 5000)?.updatedAt).toBe(3600);
  });

  test('leave fires once, suppresses heartbeat, and resume re-announces', () => {
    const presence = createDiagramCursorPresence();
    expect(presence.leave(500)).toBeNull();
    expect(presence.resume(500)).toBeNull();
    presence.move(cursor({ x: 3, y: 4, updatedAt: 1000 }));
    // pagehide, share-off and unmount can all call leave for one departure.
    expect(presence.leave(1500)).toEqual({
      kind: 'leave',
      ...cursor({ x: 0, y: 0, updatedAt: 1500 }),
    });
    expect(presence.leave(1600)).toBeNull();
    // No timer resurrection after pagehide; pageshow resume re-announces.
    expect(presence.heartbeat(5000, 5000, true)).toBeNull();
    expect(presence.resume(6000, { documentKey: 'doc-1', name: 'Ada Byron' })).toEqual({
      kind: 'cursor',
      ...cursor({ name: 'Ada Byron', x: 3, y: 4, updatedAt: 6000 }),
    });
    expect(presence.resume(6100)).toBeNull();
    expect(presence.heartbeat(7000, 5000)?.updatedAt).toBe(7000);
  });

  test('resume stays left for another document; a real move re-announces', () => {
    const presence = createDiagramCursorPresence();
    presence.move(cursor({ updatedAt: 1000 }));
    presence.leave(1500);
    expect(presence.resume(2000, { documentKey: 'doc-2' })).toBeNull();
    expect(presence.heartbeat(9000, 5000, true)).toBeNull();
    const moved = presence.move(cursor({ documentKey: 'doc-2', x: 9, updatedAt: 9500 }));
    expect(moved.kind).toBe('cursor');
    expect(moved.documentKey).toBe('doc-2');
    expect(presence.heartbeat(10_500, 5000)).toEqual({
      kind: 'cursor',
      ...cursor({ documentKey: 'doc-2', x: 9, updatedAt: 10_500 }),
    });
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

  test('oversized peer/document ids are refused, boundary ids parse', () => {
    expect(
      parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ peerId: 'p'.repeat(129) }) }),
    ).toBeNull();
    expect(
      parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ documentKey: 'd'.repeat(513) }) }),
    ).toBeNull();
    expect(
      parseDiagramCursorMessage({ kind: 'cursor', ...cursor({ peerId: 'p'.repeat(128) }) })?.peerId
        .length,
    ).toBe(128);
  });

  test('frames sent while connecting flush latest-only on open; reconnect re-announces', async () => {
    const { connectDiagramCursorRelay } = await import(
      '../../../plugins/diagram/functions/diagram-cursors/connect-diagram-cursor-relay'
    );
    interface Fake {
      readyState: number;
      sent: string[];
      closes: number;
      onopen: null | (() => void);
      onmessage: null | ((event: { data: string }) => void);
      onclose: null | (() => void);
      onerror: null | (() => void);
      send: (frame: string) => void;
      close: () => void;
    }
    const sockets: Fake[] = [];
    (globalThis as Record<string, unknown>).window = {
      location: { origin: 'http://localhost:5173' },
    };
    const relay = connectDiagramCursorRelay({
      documentKey: 'doc-1',
      onCursor: () => {},
      reconnectBaseMs: 5,
      socketFactory: () => {
        const fake: Fake = {
          readyState: 0,
          sent: [],
          closes: 0,
          onopen: null,
          onmessage: null,
          onclose: null,
          onerror: null,
          send: (frame) => fake.sent.push(frame),
          close: () => {
            fake.closes += 1;
          },
        };
        sockets.push(fake);
        return fake as unknown as WebSocket;
      },
    });
    // Two moves while CONNECTING: only the latest position flushes.
    relay.send('cursor', cursor({ x: 1 }));
    relay.send('cursor', cursor({ x: 2 }));
    const first = sockets[0] as Fake;
    expect(first.sent).toEqual([]);
    first.readyState = 1;
    first.onopen?.();
    expect(first.sent.length).toBe(1);
    expect((JSON.parse(first.sent[0] as string) as Record<string, unknown>).x).toBe(2);

    // Drop + reconnect: last cursor re-announces with a fresh stamp,
    // and a late error from the superseded socket cannot close the new one.
    first.readyState = 3;
    first.onclose?.();
    await new Promise((resolve) => setTimeout(resolve, 40));
    expect(sockets.length).toBe(2);
    const second = sockets[1] as Fake;
    first.onerror?.();
    expect(second.closes).toBe(0);
    second.readyState = 1;
    second.onopen?.();
    expect(second.sent.length).toBe(1);
    const reannounced = JSON.parse(second.sent[0] as string) as Record<string, unknown>;
    expect(reannounced.kind).toBe('cursor');
    expect(reannounced.x).toBe(2);
    expect(reannounced.updatedAt as number).toBeGreaterThan(1000);

    // A leave clears re-announce: next reconnect stays silent.
    relay.send('leave', cursor());
    expect(second.sent.length).toBe(2);
    second.readyState = 3;
    second.onclose?.();
    await new Promise((resolve) => setTimeout(resolve, 40));
    const third = sockets[2] as Fake;
    third.readyState = 1;
    third.onopen?.();
    expect(third.sent).toEqual([]);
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
