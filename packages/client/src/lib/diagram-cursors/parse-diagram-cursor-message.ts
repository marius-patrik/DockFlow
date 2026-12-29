import type { DiagramCursor } from './diagram-cursor';

/** Validate an untrusted presence message; returns null for anything malformed. */
export function parseDiagramCursorMessage(value: unknown): DiagramCursor | null {
  if (!value || typeof value !== 'object') return null;
  const record = value as Record<string, unknown>;
  if (record.kind !== 'cursor' && record.kind !== 'leave') return null;
  const { peerId, name, documentKey, x, y, updatedAt } = record;
  if (
    typeof peerId !== 'string' ||
    !peerId ||
    typeof name !== 'string' ||
    typeof documentKey !== 'string' ||
    typeof x !== 'number' ||
    !Number.isFinite(x) ||
    typeof y !== 'number' ||
    !Number.isFinite(y) ||
    typeof updatedAt !== 'number'
  ) {
    return null;
  }
  return {
    peerId,
    name: name.slice(0, 80),
    documentKey,
    x,
    y,
    updatedAt,
  };
}
