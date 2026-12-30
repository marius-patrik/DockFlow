/**
 * Document collaboration transport protocol (PLAN row 81): the wire
 * shapes client and server share over `/api/document/collaboration/ws`.
 * The server is authoritative for revision order: clients send ops
 * against the revision they saw, the server transforms them over
 * everything landed since (collaboration.ts OT), broadcasts the
 * transformed op with its new revision, and acks the sender.
 * Presence, locks and checkout ride the same socket.
 * Form follows function.
 */

import type { EditOp, PresenceSession, RangeLock } from './collaboration';

export type CollaborationClientMessage =
  | { type: 'presence'; caret: number; selectionFrom: number; selectionTo: number; region: string }
  | { type: 'op'; baseRevision: number; op: EditOp }
  | { type: 'lock'; key: string }
  | { type: 'unlock'; key: string }
  | { type: 'ping' };

export type CollaborationServerMessage =
  | {
      type: 'welcome';
      documentId: string;
      revision: number;
      presence: PresenceSession[];
      locks: RangeLock[];
    }
  | { type: 'presence'; presence: PresenceSession[] }
  | { type: 'op'; revision: number; op: EditOp }
  | { type: 'ack'; revision: number; seq: number }
  | { type: 'locks'; locks: RangeLock[] }
  | { type: 'lock-denied'; key: string; holderName: string }
  | { type: 'error'; message: string };

const MAX_OP_TEXT = 100_000;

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

/** Plain-text diff -> at most one delete + one insert op (common affixes). */
export function diffTextOps(
  before: string,
  after: string,
  authorId: string,
  seq: number,
): EditOp[] {
  if (before === after) return [];
  let start = 0;
  while (start < before.length && start < after.length && before[start] === after[start]) {
    start += 1;
  }
  let endBefore = before.length;
  let endAfter = after.length;
  while (endBefore > start && endAfter > start && before[endBefore - 1] === after[endAfter - 1]) {
    endBefore -= 1;
    endAfter -= 1;
  }
  const ops: EditOp[] = [];
  if (endBefore > start) {
    ops.push({ kind: 'delete', authorId, seq, pos: start, length: endBefore - start });
  }
  const inserted = after.slice(start, endAfter);
  if (inserted) {
    ops.push({ kind: 'insert', authorId, seq: seq + ops.length, pos: start, text: inserted });
  }
  return ops;
}
