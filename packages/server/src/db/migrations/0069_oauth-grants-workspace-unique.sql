-- idempotent: DROP IF EXISTS + CREATE IF NOT EXISTS, so applying
-- on a push-converged host (index already present) converges.
-- Shard-readiness (database.md §19, PLAN row 33): oauth_grants gains
-- the composite (workspace_id, id) parent key child rows composite-FK
-- on at the flip. The refresh-token workspace_id column itself landed
-- in migration 0054_oauth_refresh_workspace.
SET search_path = app, auth, system, public, pg_temp;--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS "oauth_grants_workspace_id_idx" ON "oauth_grants" USING btree ("workspace_id","id");
