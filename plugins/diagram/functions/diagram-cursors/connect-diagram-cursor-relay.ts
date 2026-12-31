/**
 * Server relay transport for diagram real-time cursors (PLAN row
 * 56): websocket to `/api/diagram/cursors/ws`, carrying the same
 * message shape as the BroadcastChannel transport so the layer
 * merges both through one upsert/prune path (same peerId dedupes).
 * Reconnects with capped backoff while mounted; presence is
 * ephemeral, so nothing queues while offline — the next pointer
 * move after reconnect re-announces the cursor.
 */

import { endpointWsUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import type { DiagramCursor } from './diagram-cursor';
import { parseDiagramCursorMessage } from './parse-diagram-cursor-message';

export interface DiagramCursorRelay {
  send(kind: 'cursor' | 'leave', cursor: DiagramCursor): void;
  close(): void;
}

export function connectDiagramCursorRelay(options: {
  documentKey: string;
  onCursor: (kind: 'cursor' | 'leave', cursor: DiagramCursor) => void;
  /** Injectable for tests. */
  socketFactory?: (url: string) => WebSocket;
}): DiagramCursorRelay {
  let socket: WebSocket | null = null;
  let closed = false;
  let attempt = 0;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  const connect = () => {
    if (closed) return;
    const url = endpointWsUrl(
      `/api/diagram/cursors/ws?documentKey=${encodeURIComponent(options.documentKey)}`,
    );
    const ws = options.socketFactory ? options.socketFactory(url) : new WebSocket(url);
    socket = ws;
    ws.onopen = () => {
      attempt = 0;
    };
    ws.onmessage = (event) => {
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
    ws.onclose = () => {
      // A stale socket (already replaced) or a duplicate close event
      // must not schedule a second reconnect timer.
      if (closed || socket !== ws || reconnectTimer !== undefined) return;
      attempt += 1;
      reconnectTimer = setTimeout(
        () => {
          reconnectTimer = undefined;
          connect();
        },
        Math.min(30_000, 1000 * 2 ** attempt),
      );
    };
    ws.onerror = () => ws.close();
  };
  connect();

  return {
    send(kind, cursor) {
      if (socket?.readyState === WebSocket.OPEN) {
        socket.send(JSON.stringify({ kind, ...cursor }));
      }
    },
    close() {
      closed = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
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
