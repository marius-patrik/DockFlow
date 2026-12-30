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
set search_path = app, auth, system, public, pg_temp
as $$
begin
  if p_workspace_id is null or p_user_id is null or p_user_id = '' then
    return false;
  end if;
  return exists (
    select 1 from app.workspace_members m
    where m.workspace_id = p_workspace_id
      and m.user_id = p_user_id
      and (p_roles is null or m.role = any (p_roles))
  );
end;
$$;

grant execute on function dockflow_private.has_workspace_role(uuid, text, text[]) to public;

-- Share-path helpers (db/share-rls-sql.ts, migration 0041): CAD
-- collaboration state lives in the hidden '__collab__:<designId>'
-- cad_designs row, so the share policies need the design a row
-- belongs to and the principal's share/link role on it without a
-- policy subquery on cad_designs itself (recursion). Same
-- SECURITY DEFINER shape: returns only an id/role/owner, never
-- row data. Malformed hidden-row names (user-controlled design
-- names) resolve to the row's own id, never a cast error.
create or replace function dockflow_private.cad_row_design_id(
  p_id integer,
  p_name text
) returns integer
language sql
immutable
as $$
  select case
    when p_name ~ '^__collab__:[0-9]+$' then substring(p_name from 12)::integer
    when p_name ~ '^__version__:[0-9]+:[0-9]+$'
      then split_part(substring(p_name from 13), ':', 1)::integer
    else p_id
  end;
$$;

create or replace function dockflow_private.cad_design_owner(
  p_design_id integer
) returns text
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
begin
  return (select d.user_id from app.cad_designs d where d.id = p_design_id);
end;
$$;

create or replace function dockflow_private.cad_row_owner(
  p_id integer
) returns text
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
begin
  return (select d.user_id from app.cad_designs d where d.id = p_id);
end;
$$;

create or replace function dockflow_private.cad_row_workspace(
  p_id integer
) returns uuid
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
begin
  return (select d.workspace_id from app.cad_designs d where d.id = p_id);
end;
$$;

-- Effective share role: owner is admin, else the share matched by
-- user id or account email (cadCollabRoleFor), else null.
create or replace function dockflow_private.cad_share_role(
  p_design_id integer,
  p_user_id text
) returns text
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
declare
  v_owner text;
  v_email text;
  v_role text;
begin
  if p_design_id is null or p_user_id is null or p_user_id = '' then
    return null;
  end if;
  select d.user_id into v_owner from app.cad_designs d where d.id = p_design_id;
  if v_owner is null then
    return null;
  end if;
  if v_owner = p_user_id then
    return 'admin';
  end if;
  select lower(u.email) into v_email from auth."user" u where u.id = p_user_id;
  select s ->> 'role' into v_role
  from app.cad_designs c,
       jsonb_array_elements(
         case when jsonb_typeof(c.document -> 'shares') = 'array'
              then c.document -> 'shares' else '[]'::jsonb end) s
  where c.name = '__collab__:' || p_design_id::text
    and (s ->> 'userId' = p_user_id
         or (v_email is not null and lower(s ->> 'email') = v_email))
  limit 1;
  return case when v_role in ('view', 'comment', 'edit', 'admin') then v_role else null end;
end;
$$;

-- Live share-link role for a presented token hash: revoked and
-- expired links admit nothing. Password verdicts stay in the
-- guest procedure, the only surface returning guest data.
create or replace function dockflow_private.cad_link_role(
  p_design_id integer,
  p_token_hash text
) returns text
language plpgsql
stable
security definer
set search_path = app, auth, system, public, pg_temp
as $$
declare
  v_role text;
begin
  if p_design_id is null or p_token_hash is null or p_token_hash = '' then
    return null;
  end if;
  select l ->> 'role' into v_role
  from app.cad_designs c,
       jsonb_array_elements(
         case when jsonb_typeof(c.document -> 'links') = 'array'
              then c.document -> 'links' else '[]'::jsonb end) l
  where c.name = '__collab__:' || p_design_id::text
    and l ->> 'tokenHash' = p_token_hash
    and (l ->> 'revokedAt') is null
    and ((l ->> 'expiresAt') is null or (l ->> 'expiresAt')::timestamptz > now())
  limit 1;
  return case when v_role in ('view', 'comment') then v_role else null end;
end;
$$;

grant execute on function dockflow_private.cad_row_design_id(integer, text) to public;
grant execute on function dockflow_private.cad_design_owner(integer) to public;
grant execute on function dockflow_private.cad_row_owner(integer) to public;
grant execute on function dockflow_private.cad_row_workspace(integer) to public;
grant execute on function dockflow_private.cad_share_role(integer, text) to public;
grant execute on function dockflow_private.cad_link_role(integer, text) to public;
`;
