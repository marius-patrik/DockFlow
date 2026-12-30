-- expand: share-path RLS policies (rows 9/18/47, database.md §15).
-- CAD collaboration acts cross-workspace: sharees (view/comment/
-- edit/admin, matched by user id or account email in the hidden
-- __collab__ row) and guests presenting a live share link
-- (app.share_token_hash GUC, hash only) stack permissive SELECT/
-- UPDATE/INSERT policies beside cad_designs_tenant_member_all
-- (migration 0034). Update/insert pin user_id/workspace_id to the
-- stored row/design owner, guests read design+collab rows only,
-- no share DELETE, app.workspace_id pin honoured, unset principal
-- and token fail closed. Document collaboration persists no
-- server share (room is live-only, saves are own-row), so
-- document_states stays membership-only. ENABLE without FORCE,
-- like 0029/0030: owner connection bypasses until host role flip.
-- Verbatim from packages/server/src/db/rls-helpers.ts +
-- share-rls-sql.ts (db:push applies the same SQL); replay-safe.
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

-- Share-path helpers (db/share-rls-sql.ts, migration 0036): CAD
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
set search_path = public, pg_temp
as $$
begin
  return (select d.user_id from public.cad_designs d where d.id = p_design_id);
end;
$$;

create or replace function dockflow_private.cad_row_owner(
  p_id integer
) returns text
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  return (select d.user_id from public.cad_designs d where d.id = p_id);
end;
$$;

create or replace function dockflow_private.cad_row_workspace(
  p_id integer
) returns uuid
language plpgsql
stable
security definer
set search_path = public, pg_temp
as $$
begin
  return (select d.workspace_id from public.cad_designs d where d.id = p_id);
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
set search_path = public, pg_temp
as $$
declare
  v_owner text;
  v_email text;
  v_role text;
begin
  if p_design_id is null or p_user_id is null or p_user_id = '' then
    return null;
  end if;
  select d.user_id into v_owner from public.cad_designs d where d.id = p_design_id;
  if v_owner is null then
    return null;
  end if;
  if v_owner = p_user_id then
    return 'admin';
  end if;
  select lower(u.email) into v_email from public."user" u where u.id = p_user_id;
  select s ->> 'role' into v_role
  from public.cad_designs c,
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
set search_path = public, pg_temp
as $$
declare
  v_role text;
begin
  if p_design_id is null or p_token_hash is null or p_token_hash = '' then
    return null;
  end if;
  select l ->> 'role' into v_role
  from public.cad_designs c,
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
do $$
begin
  if exists (select from pg_tables where schemaname = 'public' and tablename = 'cad_designs') then
    execute 'alter table public.cad_designs enable row level security';
    execute 'drop policy if exists cad_designs_share_select on public.cad_designs';
    execute format(
      'create policy cad_designs_share_select on public.cad_designs as permissive for select to public using (%s)',
      $expr$((dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) is not null or ((dockflow_private.cad_link_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.share_token_hash', true), ''))) is not null and not (name ~ '^__version__:[0-9]+:[0-9]+$'))) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
    execute 'drop policy if exists cad_designs_share_update on public.cad_designs';
    execute format(
      'create policy cad_designs_share_update on public.cad_designs as permissive for update to public using (%s) with check (%s)',
      $expr$(((name ~ '^__collab__:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) in ('comment', 'edit', 'admin')) or ((name ~ '^__version__:[0-9]+:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) = 'admin') or (not (name ~ '^__collab__:[0-9]+$') and not (name ~ '^__version__:[0-9]+:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) in ('edit', 'admin'))) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$, $expr$(((name ~ '^__collab__:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) in ('comment', 'edit', 'admin')) or ((name ~ '^__version__:[0-9]+:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) = 'admin') or (not (name ~ '^__collab__:[0-9]+$') and not (name ~ '^__version__:[0-9]+:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) in ('edit', 'admin'))) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid)) and user_id = dockflow_private.cad_row_owner(id) and workspace_id = dockflow_private.cad_row_workspace(id)$expr$);
    execute 'drop policy if exists cad_designs_share_insert on public.cad_designs';
    execute format(
      'create policy cad_designs_share_insert on public.cad_designs as permissive for insert to public with check (%s)',
      $expr$(((name ~ '^__collab__:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) = 'admin') or ((name ~ '^__version__:[0-9]+:[0-9]+$') and (dockflow_private.cad_share_role(dockflow_private.cad_row_design_id(id, name), nullif(current_setting('app.user_id', true), ''))) in ('edit', 'admin'))) and user_id = dockflow_private.cad_design_owner(dockflow_private.cad_row_design_id(id, name)) and ((select nullif(current_setting('app.workspace_id', true), '')::uuid) is null or workspace_id = (select nullif(current_setting('app.workspace_id', true), '')::uuid))$expr$);
  end if;
end $$;
