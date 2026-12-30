import type { AgentPage } from './agent-seq';

/**
 * Trim a `limit + 1` keyset fetch (in fetch order) to one page in
 * ascending seq order, deriving the continuation cursor from the extra
 * row's presence. `direction` is the fetch direction: 'desc' pages
 * backwards through history, 'asc' catches up forwards.
 */
export function agentPage<T extends { seq: number | null }>(
  fetched: T[],
  limit: number,
  direction: 'asc' | 'desc',
): AgentPage<T> {
  const hasMore = fetched.length > limit;
  const page = hasMore ? fetched.slice(0, limit) : fetched;
  const messages = direction === 'desc' ? [...page].reverse() : page;
  const first = messages[0]?.seq ?? null;
  const last = messages[messages.length - 1]?.seq ?? null;
  return {
    messages,
    nextBeforeSeq: direction === 'desc' && hasMore ? first : null,
    nextAfterSeq: direction === 'asc' && hasMore ? last : null,
    hasMore,
  };
}
