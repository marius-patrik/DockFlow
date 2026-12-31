/**
 * Diagram real-time cursor relay (PLAN row 56): one ephemeral room
 * per diagram document, carrying the exact BroadcastChannel message
 * shape (`{kind: 'cursor' | 'leave', peerId, name, documentKey, x,
 * y, updatedAt}`) so cross-device peers render through the same
 * client upsert/prune path as same-origin windows. Presence is
 * never persisted; empty rooms are dropped.
 *
 * Trust boundary: the socket's authenticated session supplies the
 * display name (a frame cannot impersonate another editor's name),
 * the room comes from the upgrade URL (a frame naming another
 * document is dropped), and the first frame binds the socket to
 * one peerId (later frames claiming a different peer are dropped,
 * so one window cannot move or evict another peer's cursor).
 * `updatedAt` is stamped at relay time so client stale-pruning
 * compares against one clock. Cursor frames are rate-capped per
 * socket; leave frames always pass.
 */

import { parseDiagramCursorMessage } from '@dockflow/plugin-diagram/functions/diagram-cursors/parse-diagram-cursor-message';

export interface DiagramCursorSocketData {
  kind: 'diagram-cursors';
  documentKey: string;
  userId: string;
  displayName: string;
  /** Bound by the first accepted frame; see header. */
  peerId?: string | undefined;
  lastCursorAt?: number | undefined;
}

interface SocketLike {
  data: DiagramCursorSocketData;
  send(data: string): void;
}

const MAX_FRAME_CHARS = 4096;
const MIN_CURSOR_INTERVAL_MS = 15;

const rooms = new Map<string, Set<SocketLike>>();

function broadcast(room: Set<SocketLike>, frame: string, except?: SocketLike): void {
  for (const socket of room) {
    if (socket === except) continue;
    try {
      socket.send(frame);
    } catch {
      room.delete(socket);
    }
  }
}

export function diagramCursorSocketData(
  documentKey: string,
  userId: string,
  displayName: string,
): DiagramCursorSocketData {
  return {
    kind: 'diagram-cursors',
    // Never truncate: a shortened key is a different room and every
    // frame would drop on mismatch. Length is validated at upgrade.
    documentKey,
    userId,
    displayName: (displayName || 'Editor').slice(0, 80),
  };
}

/** Test/ops visibility: live room count and socket count per room. */
export function diagramCursorRelayStats(): { rooms: number; sockets: Record<string, number> } {
  return {
    rooms: rooms.size,
    sockets: Object.fromEntries([...rooms.entries()].map(([key, room]) => [key, room.size])),
  };
}

export const diagramCursorHandlers = {
  open(ws: SocketLike): void {
    let room = rooms.get(ws.data.documentKey);
    if (!room) {
      room = new Set();
      rooms.set(ws.data.documentKey, room);
    }
    room.add(ws);
  },

  message(ws: SocketLike, raw: string | Buffer): void {
    const room = rooms.get(ws.data.documentKey);
    if (!room) return;
    const text = typeof raw === 'string' ? raw : raw.toString('utf8');
    if (text.length > MAX_FRAME_CHARS) return;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      // Malformed frame from a peer: drop it, keep the room open.
      return;
    }
    const cursor = parseDiagramCursorMessage(parsed);
    if (!cursor) return;
    if (cursor.documentKey !== ws.data.documentKey) return;
    if (ws.data.peerId === undefined) ws.data.peerId = cursor.peerId;
    else if (ws.data.peerId !== cursor.peerId) return;
    const kind = (parsed as { kind: 'cursor' | 'leave' }).kind;
    const now = Date.now();
    if (kind === 'cursor') {
      if (ws.data.lastCursorAt !== undefined && now - ws.data.lastCursorAt < MIN_CURSOR_INTERVAL_MS)
        return;
      ws.data.lastCursorAt = now;
    }
    broadcast(
      room,
      JSON.stringify({
        kind,
        peerId: cursor.peerId,
        name: ws.data.displayName,
        documentKey: ws.data.documentKey,
        x: cursor.x,
        y: cursor.y,
        updatedAt: now,
      }),
      ws,
    );
  },

  close(ws: SocketLike): void {
    const room = rooms.get(ws.data.documentKey);
    if (!room) return;
    room.delete(ws);
    if (room.size === 0) {
      rooms.delete(ws.data.documentKey);
      return;
    }
    if (ws.data.peerId) {
      broadcast(
        room,
        JSON.stringify({
          kind: 'leave',
          peerId: ws.data.peerId,
          name: ws.data.displayName,
          documentKey: ws.data.documentKey,
          x: 0,
          y: 0,
          updatedAt: Date.now(),
        }),
      );
    }
  },
};
