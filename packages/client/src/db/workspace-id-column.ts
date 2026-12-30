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
 * restore, panel SQL — can produce a null. Contract tables carry
 * `workspaceIdNotNullCheck`, the validated CHECK that enforces the
 * same invariant for writes.
 *
 * Insert-type handling for the final `SET NOT NULL` flip: contract
 * columns carry `DEFAULT NULL`, so Drizzle keeps `workspaceId`
 * optional on insert even after `.notNull()` lands (a column with a
 * default is never required on insert), while Postgres applies the
 * default and the stamp trigger replaces the null before the NOT
 * NULL check runs. Writers that omit `workspaceId` therefore resolve
 * through the trigger exactly as today, writers that pass an
 * explicit workspace keep it, and an insert that somehow bypasses
 * the trigger fails closed on NOT NULL instead of storing a null.
 * The flip itself (`.notNull()` in the contract branch below + the
 * prepared migration in
 * `packages/server/src/db/workspace-not-null-sql.ts`) stays gated on
 * `bun run db:backfill-workspaces --check` reporting zero nulls on
 * the serving host after a deploy cycle. The overloads keep each
 * variant's builder type precise (a union return would widen the
 * contract select type back to `string | null` after the flip).
 *
 * Audit/outbox pass `'set null'` and carry no default or check:
 * system actors have no workspace and erasure never deletes the
 * trail. `outbox_deliveries` passes `'set null'` too (ADR-0039): its
 * workspace is derived from its event, null exactly for system
 * events, and erasure set-nulls it with the event.
 * Parent-derived children (row 9 expand: `chat_messages`, playlist
 * joins, `music_podcast_bookmarks`, `user_active_host`,
 * `outbox_deliveries`) carry no check yet; their value is stamped
 * from the defining parent by trigger, not from an owner.
 */
function contractWorkspaceIdColumn() {
  return uuid('workspace_id')
    .references(() => workspaces.id, { onDelete: 'cascade' })
    .default(sql`null`);
}

function nullableWorkspaceIdColumn() {
  return uuid('workspace_id').references(() => workspaces.id, { onDelete: 'set null' });
}

export function workspaceIdColumn(): ReturnType<typeof contractWorkspaceIdColumn>;
export function workspaceIdColumn(
  onDelete: 'set null',
): ReturnType<typeof nullableWorkspaceIdColumn>;
export function workspaceIdColumn(onDelete: 'cascade' | 'set null' = 'cascade') {
  return onDelete === 'cascade' ? contractWorkspaceIdColumn() : nullableWorkspaceIdColumn();
}

/** Contract-phase invariant: every row on this table has a workspace. */
export function workspaceIdNotNullCheck(tableName: string, column: PgColumn) {
  return check(`${tableName}_workspace_id_not_null`, sql`${column} is not null`);
}
