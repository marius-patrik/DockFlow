-- contract: index-only drop; every dropped index is a strict btree
-- prefix of a longer same-table index that serves the same searches
-- (database.md §6 index audit, `bun run db:audit-indexes`), so no
-- running app version reads a shape that disappears.
DROP INDEX "document_states_user_idx";--> statement-breakpoint
DROP INDEX "keychain_items_user_idx";--> statement-breakpoint
DROP INDEX "search_chunks_user_entity_idx";--> statement-breakpoint
DROP INDEX "db_export_schedules_user_idx";--> statement-breakpoint
DROP INDEX "host_capability_grants_user_idx";--> statement-breakpoint
DROP INDEX "workspaces_owner_idx";
