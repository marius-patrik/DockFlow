import { WORKSPACE_CONTRACT_TABLES } from './workspace-backfill-sql';

/**
 * Prepared `workspace_id` SET NOT NULL flip (PLAN row 21, issue
 * #322; expand–contract final step). This SQL is deliberately not a
 * checked-in migration yet: the flip stays gated on the serving
 * host reporting zero nulls (`bun run db:backfill-workspaces
 * --check` READY after a deploy cycle on migration 0019's stamp
 * trigger + validated CHECKs and 0025's DEFAULT NULL). When the
 * gate passes, the flip change is mechanical:
 *
 * 1. `bun run db:backfill-workspaces --print-flip-sql` prints this
 *    SQL; save it as the next migration under
 *    `packages/server/src/db/migrations/` (next free number) with
 *    its journal entry + snapshot from `bun run db:generate`.
 * 2. Add `.notNull()` to the contract branch of
 *    `workspaceIdColumn()` (`packages/client/src/db/workspace-id-column.ts`)
 *    and remove the now-redundant `workspaceIdNotNullCheck` calls.
 *    Insert types stay unchanged: DEFAULT NULL keeps `workspaceId`
 *    optional on insert and the stamp trigger resolves omissions.
 * 3. Land through the land queue; the serving host applies the
 *    migration on its normal update.
 *
 * The SQL is fail-closed and replay-safe: every contract table is
 * asserted null-free before any ALTER runs (a dirty table aborts
 * the whole flip naming itself, even if its CHECK was dropped by
 * hand), `SET NOT NULL` is idempotent, and the redundant CHECK is
 * dropped with IF EXISTS only after NOT NULL is in force, so the
 * invariant never has a gap. The stamp trigger and DEFAULT NULL
 * stay permanently — they are how writers that omit `workspaceId`
 * resolve. `audit_events`/`outbox_events` are excluded by design:
 * system actors have no workspace.
 */
export const WORKSPACE_NOT_NULL_SQL = `-- contract: workspace_id SET NOT NULL flip (row 21); gated on
-- db:backfill-workspaces --check reporting zero nulls on the host.
-- Stamp trigger + DEFAULT NULL stay: omitted workspace_id resolves
-- to the row owner's personal workspace at insert.
${WORKSPACE_CONTRACT_TABLES.map(
  ({ table }) =>
    `DO $$ BEGIN IF EXISTS (SELECT 1 FROM "${table}" WHERE "workspace_id" IS NULL) ` +
    `THEN RAISE EXCEPTION 'workspace_id NOT NULL flip refused: null rows in ${table}'; ` +
    `END IF; END $$;--> statement-breakpoint`,
).join('\n')}
${WORKSPACE_CONTRACT_TABLES.map(
  ({ table }) =>
    `ALTER TABLE "${table}" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint\n` +
    `ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS "${table}_workspace_id_not_null";--> statement-breakpoint`,
).join('\n')}
`;
