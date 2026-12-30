-- OAuth refresh tokens carry the grant's workspace_id directly
-- (database.md §19 shard key + §22): denormalised from the grant at
-- mint time, backfilled here from the grant, then NOT NULL with the
-- same tenant RLS policy as oauth_grants/oauth_authorization_codes
-- (migration 0053 enabled RLS with no permissive policy; the column
-- lets the membership policy apply).
-- contract: oauth_refresh_tokens.workspace_id NOT NULL. The mint
-- code writing workspace_id ships in the same change as this
-- migration and Dockflow deploys app + migrations together on the
-- serving host, so no running version inserts refresh tokens
-- without workspace_id once this applies; existing rows are
-- backfilled from their grant below before the contract step.
-- SET NOT NULL rides a validated CHECK added NOT VALID first, so
-- the contract step takes no long table scan under the ACCESS
-- EXCLUSIVE lock (database.md §5).
ALTER TABLE "oauth_refresh_tokens" ADD COLUMN "workspace_id" uuid;--> statement-breakpoint
UPDATE "oauth_refresh_tokens" AS "refresh"
SET "workspace_id" = "grant"."workspace_id"
FROM "oauth_grants" AS "grant"
WHERE "grant"."id" = "refresh"."grant_id"
  AND "refresh"."workspace_id" IS NULL;--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ADD CONSTRAINT "oauth_refresh_tokens_workspace_id_not_null" CHECK ("oauth_refresh_tokens"."workspace_id" IS NOT NULL) NOT VALID;--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" VALIDATE CONSTRAINT "oauth_refresh_tokens_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ALTER COLUMN "workspace_id" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" DROP CONSTRAINT "oauth_refresh_tokens_workspace_id_not_null";--> statement-breakpoint
ALTER TABLE "oauth_refresh_tokens" ADD CONSTRAINT "oauth_refresh_tokens_workspace_id_workspaces_id_fk" FOREIGN KEY ("workspace_id") REFERENCES "public"."workspaces"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "oauth_refresh_workspace_idx" ON "oauth_refresh_tokens" USING btree ("workspace_id");--> statement-breakpoint
do $$
begin
  alter table public.oauth_refresh_tokens enable row level security;
  drop policy if exists oauth_refresh_tokens_tenant_member_all on public.oauth_refresh_tokens;
  execute format(
    'create policy %I on public.%I as permissive for all to public using (%s) with check (%s)',
    'oauth_refresh_tokens_tenant_member_all', 'oauth_refresh_tokens',
    $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$,
    $expr$dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), null) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
end $$;
