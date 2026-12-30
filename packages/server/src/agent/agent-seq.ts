import type { requireDb } from '../require-db';

export type Db = ReturnType<typeof requireDb>;

export type AgentTx = Parameters<Parameters<Db['transaction']>[0]>[0];

export interface AgentCursors {
  lastSeq: number;
  lastReadSeq: number;
  unreadCount: number;
}

export interface AgentPage<T extends { seq: number | null }> {
  messages: T[];
  /** Pass as `beforeSeq` for the next older page; null when exhausted. */
  nextBeforeSeq: number | null;
  /** Pass as `afterSeq` for the next newer page; null when exhausted. */
  nextAfterSeq: number | null;
  hasMore: boolean;
}
