/**
 * RLS membership helpers (DB slice 5 cross-tenant suite, issue #322).
 *
 * Workspace policies must answer "is this user a member/admin of that
 * workspace?" without querying `workspace_members` from inside a policy
 * on `workspace_members` itself — Postgres detects that as infinite
 * recursion and every non-owner query fails. The sanctioned mechanism
 * (database-contracts §4) is a minimal SECURITY DEFINER function in a
 * private schema: it runs as its owner (the migrator, who bypasses
 * RLS on the membership table) and returns only a boolean.
 *
 * This DDL is applied by the checked-in migration under
 * `packages/server/src/db/migrations/` for production and by `db:push`
 * (`.dev/scripts/db-push.ts`) before drizzle-kit pushes the policies
 * that reference it, so a fresh database converges either way.
 */
export const RLS_HELPERS_SQL = `
create schema if not exists dockflow_private;
grant usage on schema dockflow_private to public;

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
$$;

grant execute on function dockflow_private.has_workspace_role(uuid, text, text[]) to public;
`;
