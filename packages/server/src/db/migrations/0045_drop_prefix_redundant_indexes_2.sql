-- contract: index-only drop; every dropped index is a strict btree
-- prefix of the table primary key / unique index that serves the same
-- searches (database.md §6 index audit, `bun run db:audit-indexes`),
-- so no running app version reads a shape that disappears.
DROP INDEX "idempotency_keys_workspace_idx";--> statement-breakpoint
DROP INDEX "service_keys_user_idx";--> statement-breakpoint
DROP INDEX "workspace_members_workspace_idx";
