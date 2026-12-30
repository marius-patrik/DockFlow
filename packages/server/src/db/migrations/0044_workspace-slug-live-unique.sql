-- Live-only workspace slug uniqueness (database.md §11 soft delete):
-- workspaces_owner_slug_idx becomes partial WHERE deleted_at IS NULL,
-- so soft-deleting a workspace frees its slug for reuse and restoring
-- over a reused live slug surfaces a unique violation. The personal
-- index already carries the live predicate; this aligns the slug
-- index and the ownership-transfer clash check (already live-only).
DROP INDEX "workspaces_owner_slug_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "workspaces_owner_slug_idx" ON "workspaces" USING btree ("owner_id","slug") WHERE "workspaces"."deleted_at" is null;
