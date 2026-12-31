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

export const MAX_OP_TEXT = 100_000;
export { diffTextOps } from './diff-text-ops';
