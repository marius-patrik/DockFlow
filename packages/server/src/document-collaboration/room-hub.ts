import { acquireLock } from '@dockflow/client/lib/document/acquire-lock';
import type {
  AuthorIdentity,
  EditOp,
  PresenceSession,
  RangeLock,
} from '@dockflow/client/lib/document/collaboration';
import type {
  CollaborationClientMessage,
  CollaborationServerMessage,
} from '@dockflow/client/lib/document/collaboration-transport';
import { heartbeat } from '@dockflow/client/lib/document/heartbeat';
import { joinPresence } from '@dockflow/client/lib/document/join-presence';
import { leavePresence } from '@dockflow/client/lib/document/leave-presence';
import { parseCollaborationClientMessage } from '@dockflow/client/lib/document/parse-collaboration-client-message';
import { prunePresence } from '@dockflow/client/lib/document/prune-presence';
import { releaseLock } from '@dockflow/client/lib/document/release-lock';
import { transformAgainst } from '@dockflow/client/lib/document/transform-against';

function roomFor(documentId: string): Room {
  let room = rooms.get(documentId);
  if (!room) {
    room = {
      revision: 0,
      history: [],
      historyBase: 0,
      presence: [],
      locks: [],
      sockets: new Set(),
    };
    rooms.set(documentId, room);
  }
  return room;
}

function broadcast(room: Room, message: CollaborationServerMessage, except?: SocketLike): void {
  const frame = JSON.stringify(message);
  for (const socket of room.sockets) {
    if (socket === except) continue;
    try {
      socket.send(frame);
    } catch {
      room.sockets.delete(socket);
    }
  }
}

export interface CollaborationSocketData {
  kind: 'document-collaboration';
  documentId: string;
  author: AuthorIdentity;
}

interface SocketLike {
  data: CollaborationSocketData;
  send(data: string): void;
}

interface Room {
  revision: number;
  history: EditOp[];
  /** Revision of history[0]; older bases transform over all kept ops. */
  historyBase: number;
  presence: PresenceSession[];
  locks: RangeLock[];
  sockets: Set<SocketLike>;
}

const HISTORY_CAP = 1000;

export const rooms = new Map<string, Room>();

export const documentCollaborationHandlers = {
  open(ws: SocketLike): void {
    const room = roomFor(ws.data.documentId);
    room.sockets.add(ws);
    room.presence = prunePresence(
      joinPresence(room.presence, ws.data.author, Date.now()),
      Date.now(),
    );
    ws.send(
      JSON.stringify({
        type: 'welcome',
        documentId: ws.data.documentId,
        revision: room.revision,
        presence: room.presence,
        locks: room.locks,
      } satisfies CollaborationServerMessage),
    );
    broadcast(room, { type: 'presence', presence: room.presence }, ws);
  },

  message(ws: SocketLike, raw: string | Buffer): void {
    const room = roomFor(ws.data.documentId);
    const message: CollaborationClientMessage | null = parseCollaborationClientMessage(
      typeof raw === 'string' ? raw : raw.toString('utf8'),
    );
    if (!message) {
      ws.send(JSON.stringify({ type: 'error', message: 'Malformed collaboration frame' }));
      return;
    }
    const now = Date.now();
    switch (message.type) {
      case 'ping':
        room.presence = heartbeat(room.presence, ws.data.author.id, {}, now);
        return;
      case 'presence':
        room.presence = prunePresence(
          heartbeat(
            room.presence,
            ws.data.author.id,
            {
              caret: message.caret,
              selectionFrom: message.selectionFrom,
              selectionTo: message.selectionTo,
              region: message.region,
            },
            now,
          ),
          now,
        );
        broadcast(room, { type: 'presence', presence: room.presence }, ws);
        return;
      case 'lock': {
        const result = acquireLock(room.locks, message.key, ws.data.author, now);
        room.locks = result.locks;
        if (result.granted) {
          broadcast(room, { type: 'locks', locks: room.locks });
        } else {
          ws.send(
            JSON.stringify({
              type: 'lock-denied',
              key: message.key,
              holderName: result.holder?.authorName ?? 'Another author',
            } satisfies CollaborationServerMessage),
          );
        }
        return;
      }
      case 'unlock':
        room.locks = releaseLock(room.locks, message.key, ws.data.author.id);
        broadcast(room, { type: 'locks', locks: room.locks });
        return;
      case 'op': {
        // The socket's authenticated author wins over the claimed one.
        const claimed = { ...message.op, authorId: ws.data.author.id };
        const since = room.history.slice(Math.max(0, message.baseRevision - room.historyBase));
        const op = transformAgainst(claimed, since);
        room.history.push(op);
        if (room.history.length > HISTORY_CAP) {
          const drop = room.history.length - HISTORY_CAP;
          room.history = room.history.slice(drop);
          room.historyBase += drop;
        }
        room.revision += 1;
        broadcast(room, { type: 'op', revision: room.revision, op }, ws);
        ws.send(
          JSON.stringify({
            type: 'ack',
            revision: room.revision,
            seq: op.seq,
          } satisfies CollaborationServerMessage),
        );
        return;
      }
    }
  },

  close(ws: SocketLike): void {
    const room = rooms.get(ws.data.documentId);
    if (!room) return;
    room.sockets.delete(ws);
    room.presence = leavePresence(room.presence, ws.data.author.id);
    room.locks = room.locks.filter((lock) => lock.authorId !== ws.data.author.id);
    if (room.sockets.size === 0) {
      rooms.delete(ws.data.documentId);
      return;
    }
    broadcast(room, { type: 'presence', presence: room.presence });
    broadcast(room, { type: 'locks', locks: room.locks });
  },
};
