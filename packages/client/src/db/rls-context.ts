import { AsyncLocalStorage } from 'node:async_hooks';

/**
 * Per-request RLS context (database.md §15): the verified principal
 * every tenant-table statement runs as. Entry points that have
 * verified a session (`protectedProcedure`, the agent HTTP handler)
 * or own a background job (`withSystemActor` callers, maintenance)
 * establish it with `runWithRlsContext`; the pool layer
 * (`apply-rls-context-to-pool.ts`) stamps it transaction-locally
 * (`set_config(..., true)`) onto every statement and transaction on
 * the app/read pools, so every tenant writer — present and future,
 * single-statement or transactional — runs under the GUCs the
 * tenant/audit/outbox policies key on, with no per-writer wiring to
 * forget. Tenant id comes from the verified session (or the outbox
 * event being delivered), never from request input.
 *
 * This module lives beside the pool because the pool is the
 * enforcement point; `packages/server/src/workspace-rls.ts` is the
 * server-facing facade (`withWorkspace`/`withSystemActor`/
 * `setRlsContext` for explicit transactions, which override the
 * ambient context inside their transaction).
 */
export interface RlsContext {
  userId?: string | null;
  workspaceId?: string | null;
  systemActor?: boolean;
  /** SHA-256 hex of a presented share-link token (guest path). */
  shareTokenHash?: string | null;
}

/** Validated, trimmed context: exactly what the pool stamps. */
export interface NormalizedRlsContext {
  userId: string | null;
  workspaceId: string | null;
  systemActor: boolean;
  shareTokenHash: string | null;
}

export const rlsContextStorage = new AsyncLocalStorage<NormalizedRlsContext>();
