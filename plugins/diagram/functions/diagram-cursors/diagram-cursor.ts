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

/** Caps on untrusted presence ids (parse + server relay room key). */
export const DIAGRAM_CURSOR_MAX_PEER_ID_CHARS = 128;
export const DIAGRAM_CURSOR_MAX_DOCUMENT_KEY_CHARS = 512;

export const PALETTE = [
  '#2563eb',
  '#dc2626',
  '#059669',
  '#d97706',
  '#7c3aed',
  '#db2777',
  '#0891b2',
];

export { diagramCursorColor } from './diagram-cursor-color';
export { diagramCursorInitials } from './diagram-cursor-initials';
