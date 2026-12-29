-- RLS membership helper (packages/server/src/db/rls-helpers.ts):
-- policies below reference it, so it is created first in the same
-- migration. A policy subquery on workspace_members recurses
-- infinitely under a non-owner role; this SECURITY DEFINER function
-- is the audited bypass.
create schema if not exists dockflow_private;--> statement-breakpoint
grant usage on schema dockflow_private to public;--> statement-breakpoint
create or replace function dockflow_private.has_workspace_role(
  p_workspace_id uuid,
  p_user_id text,
  p_roles text[]
) returns boolean
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  if p_workspace_id is null or p_user_id is null or p_user_id = '' then
    return false;
  end if;
  return exists (
    select 1 from public.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = p_user_id
      and (p_roles is null or m.role = any (p_roles))
  );
end;
$$;--> statement-breakpoint
grant execute on function dockflow_private.has_workspace_role(uuid, text, text[]) to public;--> statement-breakpoint
CREATE POLICY "workspace_invites_token_select" ON "workspace_invites" AS PERMISSIVE FOR SELECT TO public USING ("workspace_invites"."token_hash" = nullif(current_setting('app.invite_token_hash', true), ''));--> statement-breakpoint
CREATE POLICY "workspace_invites_token_claim" ON "workspace_invites" AS PERMISSIVE FOR UPDATE TO public USING ("workspace_invites"."token_hash" = nullif(current_setting('app.invite_token_hash', true), '')) WITH CHECK ("workspace_invites"."token_hash" = nullif(current_setting('app.invite_token_hash', true), ''));--> statement-breakpoint
CREATE POLICY "workspace_members_self_insert" ON "workspace_members" AS PERMISSIVE FOR INSERT TO public WITH CHECK ("workspace_members"."user_id" = nullif(current_setting('app.user_id', true), '') and (
        exists (
          select 1 from workspaces w
          where w.id = "workspace_members"."workspace_id" and w.owner_id = nullif(current_setting('app.user_id', true), '')
        )
        or exists (
          select 1 from workspace_invites i
          where i.workspace_id = "workspace_members"."workspace_id"
            and i.accepted_by = nullif(current_setting('app.user_id', true), '')
            and i.accepted_at is not null
        )
      ));--> statement-breakpoint
ALTER POLICY "workspace_invites_admin_all" ON "workspace_invites" TO public USING (dockflow_private.has_workspace_role("workspace_invites"."workspace_id", nullif(current_setting('app.user_id', true), ''), array['owner', 'admin'])) WITH CHECK (dockflow_private.has_workspace_role("workspace_invites"."workspace_id", nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']));--> statement-breakpoint
ALTER POLICY "workspace_members_admin_all" ON "workspace_members" TO public USING (dockflow_private.has_workspace_role("workspace_members"."workspace_id", nullif(current_setting('app.user_id', true), ''), array['owner', 'admin'])) WITH CHECK (dockflow_private.has_workspace_role("workspace_members"."workspace_id", nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']));--> statement-breakpoint
ALTER POLICY "workspaces_member_select" ON "workspaces" TO public USING (dockflow_private.has_workspace_role("workspaces"."id", nullif(current_setting('app.user_id', true), ''), null));