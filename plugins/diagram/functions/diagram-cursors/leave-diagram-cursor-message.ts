import type { DiagramCursor } from './diagram-cursor';

/**
 * Presence-leave frame for one peer. Sent on unmount and on `pagehide`:
 * closing a window never runs React cleanup, so without the pagehide
 * send peers keep a ghost cursor until the stale prune. The frame
 * parses through `parseDiagramCursorMessage` like a cursor frame.
 */
export function leaveDiagramCursorMessage(peer: {
  peerId: string;
  name: string;
  documentKey: string;
  updatedAt: number;
}): { kind: 'leave' } & DiagramCursor {
  return {
    kind: 'leave',
    peerId: peer.peerId,
    name: peer.name,
    documentKey: peer.documentKey,
    x: 0,
    y: 0,
    updatedAt: peer.updatedAt,
  };
}
