/**
 * Real-time diagram cursors (PLAN row 56). Presence is ephemeral data:
 * peer id, display name, flow-space position, timestamp, document key.
 * One message shape rides both transports: BroadcastChannel between
 * windows of the same origin and the server relay
 * (`/api/diagram/cursors/ws`) across devices.
 */
export interface DiagramCursor {
  peerId: string;
  name: string;
  documentKey: string;
  x: number;
  y: number;
  updatedAt: number;
}

export const DIAGRAM_CURSOR_CHANNEL = 'dockflow:diagram-cursors';

/** Frame identity caps, enforced identically by the parser and the
 * relay upgrade so a key is never silently truncated into another
 * document's room (frames would then drop on key mismatch). */
export const DIAGRAM_CURSOR_MAX_PEER_ID_CHARS = 128;
export const DIAGRAM_CURSOR_MAX_DOCUMENT_KEY_CHARS = 512;

const PALETTE = ['#2563eb', '#dc2626', '#059669', '#d97706', '#7c3aed', '#db2777', '#0891b2'];

/** Stable colour per peer, same in every window. */
export function diagramCursorColor(peerId: string): string {
  let hash = 0;
  for (const char of peerId) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return PALETTE[hash % PALETTE.length] as string;
}

export function diagramCursorInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return parts
    .slice(0, 2)
    .map((part) => (Array.from(part)[0] as string).toUpperCase())
    .join('');
}
