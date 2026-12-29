import { uuid } from 'drizzle-orm/pg-core';
import { workspaces } from './workspace-schema';

/**
 * Expand-phase `workspace_id` column (DB slice 5 backfill, PLAN row 27,
 * issue #322; database-contracts §2/§13 DB-2): nullable so the previous
 * app version keeps writing rows against the new schema, backfilled to
 * each owner's personal workspace by
 * `packages/server/src/db/workspace-backfill-sql.ts` (migration + the
 * `db:push` convergence step), and dual-written by new writers as they
 * adopt it. The contract step (`NOT NULL` + tenant RLS policies) lands
 * once every writer dual-writes. Audit/outbox pass `'set null'` so
 * workspace erasure never deletes the trail.
 */
export function workspaceIdColumn(onDelete: 'cascade' | 'set null' = 'cascade') {
  return uuid('workspace_id').references(() => workspaces.id, { onDelete });
}
