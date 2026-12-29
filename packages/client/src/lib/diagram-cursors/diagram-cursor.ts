/**
 * Real-time diagram cursors (PLAN row 79). Presence is ephemeral data:
 * peer id, display name, flow-space position, timestamp, document key.
 * Transport is BroadcastChannel between windows of the same origin;
 * the message shape is the contract a server relay would carry unchanged.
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
