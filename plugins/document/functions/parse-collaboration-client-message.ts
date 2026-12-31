import { type CollaborationClientMessage, MAX_OP_TEXT } from './collaboration-transport';

/** Junk-tolerant parse of a client frame; null = drop the frame. */
export function parseCollaborationClientMessage(raw: string): CollaborationClientMessage | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw) as unknown;
  } catch {
    // Junk frame from a peer: drop it (null is the parse contract).
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const message = parsed as Record<string, unknown>;
  switch (message.type) {
    case 'ping':
      return { type: 'ping' };
    case 'presence': {
      const num = (value: unknown) =>
        typeof value === 'number' && Number.isFinite(value) ? Math.max(0, Math.floor(value)) : 0;
      return {
        type: 'presence',
        caret: num(message.caret),
        selectionFrom: num(message.selectionFrom),
        selectionTo: num(message.selectionTo),
        region: typeof message.region === 'string' ? message.region.slice(0, 64) : 'body',
      };
    }
    case 'lock':
    case 'unlock':
      return typeof message.key === 'string' && message.key.length <= 256
        ? { type: message.type, key: message.key }
        : null;
    case 'op': {
      const op = message.op as Record<string, unknown> | undefined;
      if (!op || typeof message.baseRevision !== 'number') return null;
      const base = {
        authorId: typeof op.authorId === 'string' ? op.authorId.slice(0, 128) : '',
        seq: typeof op.seq === 'number' ? Math.floor(op.seq) : 0,
        pos: typeof op.pos === 'number' ? Math.max(0, Math.floor(op.pos)) : 0,
      };
      if (!base.authorId) return null;
      if (op.kind === 'insert' && typeof op.text === 'string' && op.text.length <= MAX_OP_TEXT) {
        return {
          type: 'op',
          baseRevision: Math.max(0, Math.floor(message.baseRevision)),
          op: { kind: 'insert', ...base, text: op.text },
        };
      }
      if (op.kind === 'delete' && typeof op.length === 'number') {
        return {
          type: 'op',
          baseRevision: Math.max(0, Math.floor(message.baseRevision)),
          op: { kind: 'delete', ...base, length: Math.max(0, Math.floor(op.length)) },
        };
      }
      return null;
    }
    default:
      return null;
  }
}
