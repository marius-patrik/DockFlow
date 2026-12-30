import { sql } from 'drizzle-orm';
import { uuid } from 'drizzle-orm/pg-core';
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
 * restore, panel SQL — can produce a null. The serving host reported
 * zero nulls across all 27 workspace tables, so contract tables now
 * carry the literal `SET NOT NULL` (migration
 * `0039_workspace_id_not_null`); the validated CHECKs that guarded
 * the interim are dropped in the same migration, after NOT NULL is
 * in force, so the invariant never has a gap.
 *
 * Contract columns keep `DEFAULT NULL`: Drizzle keeps `workspaceId`
 * optional on insert for a column with a default, Postgres applies
 * the default, and the stamp trigger replaces the null with the row
 * owner's personal workspace before the NOT NULL check runs. Writers
 * that omit `workspaceId` resolve through the trigger exactly as
 * before, writers that pass an explicit workspace keep it, and an
 * insert that somehow bypasses the trigger fails closed on NOT NULL
 * instead of storing a null. The overloads keep each variant's
 * builder type precise (a union return would widen the contract
 * select type back to `string | null`).
 *
 * Audit/outbox pass `'set null'` and stay nullable with no default:
 * system actors have no workspace and erasure never deletes the
 * trail. `outbox_deliveries` passes `'set null'` too (ADR-0039): its
 * workspace is derived from its event, null exactly for system
 * events, and erasure set-nulls it with the event.
 * Parent-derived children (row 9 expand: `chat_messages`, playlist
 * joins, `music_podcast_bookmarks`, `user_active_host`) use
 * `parentWorkspaceIdColumn`: nullable + DEFAULT NULL + cascade FK, no
 * check yet; their value is stamped from the defining parent by
 * trigger, not from an owner, and stays null until the parent
 * converges, so they cannot carry the contract NOT NULL yet.
 * `outbox_deliveries` is the system-nullable sibling (above): stamped
 * exactly from its event, null for system events.
 */
function contractWorkspaceIdColumn() {
  return uuid('workspace_id')
    .notNull()
    .default(sql`null`)
    .references(() => workspaces.id, { onDelete: 'cascade' });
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

/** Parent-derived child column: nullable until its own flip. */
export function parentWorkspaceIdColumn() {
  return uuid('workspace_id')
    .default(sql`null`)
    .references(() => workspaces.id, { onDelete: 'cascade' });
}
