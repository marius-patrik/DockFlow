import { sql } from 'drizzle-orm';
import { check, type PgColumn, uuid } from 'drizzle-orm/pg-core';
import { workspaces } from './workspace-schema';

/**
 * `workspace_id` column (DB slice 5 backfill, PLAN row 21, issue #322;
 * database-contracts §2/§13 DB-2). Expand phase added it nullable and
 * backfilled existing rows to each owner's personal workspace
 * (`packages/server/src/db/workspace-backfill-sql.ts`); the contract
 * phase stamps every new write at the database
 * (`packages/server/src/db/workspace-stamp-sql.ts` trigger fills a
 * null from the row owner's personal workspace, explicit values are
 * preserved), so no writer — current, previous version, backup
 * restore, panel SQL — can produce a null. The column stays nullable
 * in the schema until the final `SET NOT NULL` flip, gated on
 * `bun run db:backfill-workspaces` reporting zero nulls on the host;
 * until then contract tables carry `workspaceIdNotNullCheck`, the
 * validated CHECK that enforces the same invariant for writes.
 * Audit/outbox pass `'set null'` and carry no check: system actors
 * have no workspace and erasure never deletes the trail.
 * Parent-derived children (row 9 expand: `chat_messages`, playlist
 * joins, `music_podcast_bookmarks`, `user_active_host`) use the same
 * column with no check yet; their value is stamped from the defining
 * parent by trigger, not from an owner.
 */
export function workspaceIdColumn(onDelete: 'cascade' | 'set null' = 'cascade') {
  return uuid('workspace_id').references(() => workspaces.id, { onDelete });
}

/** Contract-phase invariant: every row on this table has a workspace. */
export function workspaceIdNotNullCheck(tableName: string, column: PgColumn) {
  return check(`${tableName}_workspace_id_not_null`, sql`${column} is not null`);
}
