/**
 * Document collaboration client transport (PLAN row 81): websocket to
 * the server room with reconnect/backoff, configurable heartbeat,
 * presence + op sending, and an offline op queue that rebases over
 * ops landed while disconnected (mergeOfflineQueue) before resending.
 * Transport mode/heartbeat come from `document.collaborationTransport`
 * / `document.collaborationHeartbeatSeconds` settings at the call site.
 * Form follows function.
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { endpointWsUrl } from '@dockflow/lib/remote-servers/active-endpoint';
import {
  type EditOp,
  enqueueOffline,
  mergeOfflineQueue,
  type OfflineQueue,
  type PresenceSession,
  type RangeLock,
} from './collaboration';
import type {
  CollaborationClientMessage,
  CollaborationServerMessage,
} from '../document/collaboration-transport';
import { endpointCredentials, endpointUrl, endpointWsUrl } from '../remote-servers/active-endpoint';
import { collaborationWsUrl } from './collaboration-ws-url';
} from './collaboration-transport';

export interface DocumentCollaborationConnection {
  sendPresence(caret: number, selectionFrom: number, selectionTo: number, region?: string): void;
  sendOp(op: EditOp): void;
  lock(key: string): void;
  unlock(key: string): void;
  close(): void;
  readonly revision: number;
}

export interface ConnectDocumentCollaborationOptions {
  documentId: string;
  heartbeatSeconds?: number;
  onPresence?: (presence: PresenceSession[]) => void;
  onRemoteOp?: (op: EditOp, revision: number) => void;
  onLocks?: (locks: RangeLock[]) => void;
  onStatus?: (status: 'connecting' | 'live' | 'offline') => void;
  /** Injectable for tests. */
  socketFactory?: (url: string) => WebSocket;
  /** Injectable for tests: sticky owner lookup (database.md §22). */
  routeFetcher?: (documentId: string) => Promise<{ isLocal: boolean; ownerUrl: string } | null>;
}

export function connectDocumentCollaboration(
  options: ConnectDocumentCollaborationOptions,
): DocumentCollaborationConnection {
  const heartbeatMs = Math.max(2, options.heartbeatSeconds ?? 15) * 1000;
  let socket: WebSocket | null = null;
  let revision = 0;
  let closed = false;
  let attempt = 0;
  let queue: OfflineQueue = { ops: [] };
  let landedWhileOffline: EditOp[] = [];
  let heartbeatTimer: ReturnType<typeof setInterval> | undefined;
  let reconnectTimer: ReturnType<typeof setTimeout> | undefined;

  const send = (message: CollaborationClientMessage) => {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message));
  };

  let connectGeneration = 0;
  const connect = () => {
    if (closed) return;
    options.onStatus?.(attempt === 0 ? 'connecting' : 'offline');
    const generation = ++connectGeneration;
    const localUrl = endpointWsUrl(
      `/api/document/collaboration/ws?documentId=${encodeURIComponent(options.documentId)}`,
    );
    // Sticky owner preflight (database.md §22): ask the active
    // instance who owns this document, then open the room websocket
    // on the owner so presence/ops never split across instances.
    // A failed lookup connects locally; a non-owner server refuses
    // by name and the reconnect re-runs the lookup.
    void (async () => {
      let route: { isLocal: boolean; ownerUrl: string } | null = null;
      try {
        route = options.routeFetcher
          ? await options.routeFetcher(options.documentId)
          : await fetch(
              endpointUrl(
                `/api/document/collaboration/route?documentId=${encodeURIComponent(options.documentId)}`,
              ),
              { credentials: endpointCredentials() },
            ).then(async (response) =>
              response.ok
                ? ((await response.json()) as { isLocal: boolean; ownerUrl: string })
                : null,
            );
      } catch (error) {
        ignoreCaughtError(
          'collaboration route lookup',
          error,
          'connecting to the active endpoint; a non-owner refuses and reconnect re-routes',
        );
      }
      if (closed || generation !== connectGeneration) return;
      openSocket(collaborationWsUrl(options.documentId, route, localUrl));
    })();
  };

  const openSocket = (url: string) => {
    socket = options.socketFactory ? options.socketFactory(url) : new WebSocket(url);
    socket.onopen = () => {
      attempt = 0;
      options.onStatus?.('live');
      heartbeatTimer = setInterval(() => send({ type: 'ping' }), heartbeatMs);
    };
    socket.onmessage = (event) => {
      let message: CollaborationServerMessage;
      try {
        message = JSON.parse(String(event.data)) as CollaborationServerMessage;
      } catch (error) {
        ignoreCaughtError(
          'parse collaboration message',
          error,
          'a malformed server frame is dropped; the next frame resyncs',
        );
        return;
      }
      switch (message.type) {
        case 'welcome': {
          revision = message.revision;
          options.onPresence?.(message.presence);
          options.onLocks?.(message.locks);
          if (queue.ops.length > 0) {
            const { merged } = mergeOfflineQueue(queue, landedWhileOffline);
            queue = { ops: [] };
            landedWhileOffline = [];
            for (const op of merged) send({ type: 'op', baseRevision: revision, op });
          }
          break;
        }
        case 'presence':
          options.onPresence?.(message.presence);
          break;
        case 'locks':
          options.onLocks?.(message.locks);
          break;
        case 'op':
          revision = message.revision;
          landedWhileOffline.push(message.op);
          options.onRemoteOp?.(message.op, message.revision);
          break;
        case 'ack':
          revision = message.revision;
          break;
        default:
          break;
      }
    };
    socket.onclose = () => {
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (closed) return;
      options.onStatus?.('offline');
      attempt += 1;
      reconnectTimer = setTimeout(connect, Math.min(30_000, 1000 * 2 ** attempt));
    };
    socket.onerror = () => socket?.close();
  };
  connect();

  return {
    get revision() {
      return revision;
    },
    sendPresence(caret, selectionFrom, selectionTo, region = 'body') {
      send({ type: 'presence', caret, selectionFrom, selectionTo, region });
    },
    sendOp(op) {
      if (socket?.readyState === WebSocket.OPEN) {
        send({ type: 'op', baseRevision: revision, op });
      } else {
        queue = enqueueOffline(queue, op);
      }
    },
    lock(key) {
      send({ type: 'lock', key });
    },
    unlock(key) {
      send({ type: 'unlock', key });
    },
    close() {
      closed = true;
      connectGeneration += 1;
      if (heartbeatTimer) clearInterval(heartbeatTimer);
      if (reconnectTimer) clearTimeout(reconnectTimer);
      socket?.close();
    },
  };
}
