/**
 * Server relay transport for diagram real-time cursors (PLAN row
 * 56): websocket to `/api/diagram/cursors/ws`, carrying the same
 * message shape as the BroadcastChannel transport so the layer
 * merges both through one upsert/prune path (same peerId dedupes).
 * Reconnects with capped backoff while mounted; presence is
 * ephemeral, so nothing queues while offline beyond the latest
 * frame — a frame sent while CONNECTING/reconnecting is held
 * (latest only) and flushed on open, and after a reconnect the
 * last cursor frame is re-announced with a fresh timestamp so
 * peers see this cursor again without waiting for the next
 * pointer move. A `leave` is never re-announced.
 */

import { endpointWsUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import type { DiagramCursor } from './diagram-cursor';
import { parseDiagramCursorMessage } from './parse-diagram-cursor-message';

export interface DiagramCursorRelay {
  send(kind: 'cursor' | 'leave', cursor: DiagramCursor): void;
  close(): void;
}

type Frame = { kind: 'cursor' | 'leave' } & DiagramCursor;

export function connectDiagramCursorRelay(options: {
  documentKey: string;
  onCursor: (kind: 'cursor' | 'leave', cursor: DiagramCursor) => void;
  /** Injectable for tests. */
  socketFactory?: (url: string) => WebSocket;
  /** First reconnect delay; doubles per attempt, capped at 30s. Injectable for tests. */
  reconnectBaseMs?: number;
}): DiagramCursorRelay {
  const baseMs = options.reconnectBaseMs ?? 2000;
  let socket: WebSocket | null = null;
  let closed = false;
  let attempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
  /** Latest frame not yet delivered (socket not OPEN); flushed on open. */
  let pending: Frame | null = null;
  /** Last cursor frame delivered or queued, for reconnect re-announce. */
  let lastCursor: DiagramCursor | null = null;

  const connect = () => {
    if (closed) return;
    const url = endpointWsUrl(
      `/api/diagram/cursors/ws?documentKey=${encodeURIComponent(options.documentKey)}`,
    );
    const current = options.socketFactory ? options.socketFactory(url) : new WebSocket(url);
    socket = current;
    // Every handler checks identity: events from a superseded socket
    // (error/close racing a reconnect) must not close, feed, or
    // reschedule over the live socket.
    current.onopen = () => {
      if (socket !== current || closed) return;
      attempt = 0;
      if (pending) {
        const frame = pending;
        pending = null;
        current.send(JSON.stringify(frame));
      } else if (lastCursor) {
        current.send(JSON.stringify({ kind: 'cursor', ...lastCursor, updatedAt: Date.now() }));
      }
    };
    current.onmessage = (event) => {
      if (socket !== current) return;
      let parsed: unknown;
      try {
        parsed = JSON.parse(String(event.data));
      } catch {
        // Malformed frame from the relay: drop it, keep listening.
        return;
      }
      const cursor = parseDiagramCursorMessage(parsed);
      if (!cursor) return;
      options.onCursor((parsed as { kind: 'cursor' | 'leave' }).kind, cursor);
    };
    current.onclose = () => {
      // A stale socket (already replaced) or a duplicate close event
      // must not schedule a second reconnect timer.
      if (closed || socket !== current || reconnectTimer !== undefined) return;
      socket = null;
      attempt += 1;
      reconnectTimer = setTimeout(
        () => {
          reconnectTimer = undefined;
          connect();
        },
        Math.min(30_000, baseMs * 2 ** (attempt - 1)),
      );
    };
    current.onerror = () => {
      if (socket === current) current.close();
    };
  };
  connect();

  return {
    send(kind, cursor) {
      if (closed) return;
      lastCursor = kind === 'cursor' ? cursor : null;
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ kind, ...cursor }));
      } else {
        // Latest only: presence is ephemeral, older positions are stale.
        pending = { kind, ...cursor };
      }
    },
    close() {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
      pending = null;
      lastCursor = null;
      socket?.close();
      // Closing a CONNECTING socket logs a browser console warning
      // ("closed before the connection is established"); defer the
      // close until it opens so teardown stays console-clean.
      if (socket?.readyState === WebSocket.CONNECTING) {
        const pending = socket;
        pending.onopen = () => pending.close();
      } else {
        socket?.close();
      }
      socket = null;
    },
  };
}
