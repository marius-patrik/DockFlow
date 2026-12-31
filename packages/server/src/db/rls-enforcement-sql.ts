import { INTERNAL_TABLES } from '../database/internal-tables';

/**
 * Idempotent DDL that makes workspace RLS enforceable by a non-owner
 * app role (database.md §5/§15): provision migrator/app/panel roles
 * when the connecting role may, grant the app role DML (never
 * ownership), grant the panel role DML minus internal tables, make
 * the app a panel member (SET LOCAL ROLE), set default privileges so
 * future migrator-created tables inherit the grants, and FORCE row
 * security once the SECURITY DEFINER helper's owner bypasses RLS.
 * Workspace policies are recreated with their exact expressions:
 * drizzle-kit push creates them expression-less on some Postgres
 * versions (deny-all for a non-owner), which owner-bypass masked.
 *
 * Every step is conditional and notice-on-skip: on a hosted Postgres
 * where the migration role lacks CREATEROLE/superuser this is a no-op
 * instead of a failed deploy, and `DATABASE_RLS_ENFORCEMENT=enforce`
 * then refuses startup naming the blockers. Passwords, LOGIN and
 * ownership transfer are host actions (`bun run db:roles`), never
 * migration content. Applied by migration 0013, by `db:push` after
 * drizzle-kit, and by the db:roles ops script.
 */

export interface RlsRoleNames {
  migrator: string;
  app: string;
  panel: string;
}

const ROLE_IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;

function ident(name: string): string {
  if (!ROLE_IDENT.test(name))
    throw new Error(`Invalid Postgres role name: ${JSON.stringify(name)}`);
  return `"${name}"`;
}

export function rlsEnforcementSql(names: RlsRoleNames, slowLogMs = 1000): string {
  const slowLog = Number.isInteger(slowLogMs) && slowLogMs >= -1 ? slowLogMs : 1000;
  const migrator = ident(names.migrator);
  const app = ident(names.app);
  const panel = ident(names.panel);
  const internal = [...INTERNAL_TABLES]
    .sort()
    .map((t) => `'${t}'`)
    .join(', ');
  return `
do $$
declare
  me record;
begin
  select rolsuper, rolcreaterole into me from pg_roles where rolname = current_user;
  if me.rolsuper or me.rolcreaterole then
    if not exists (select from pg_roles where rolname = '${names.migrator}') then
      create role ${migrator} nologin;
    end if;
    if not exists (select from pg_roles where rolname = '${names.app}') then
      create role ${app} nologin;
    end if;
    if not exists (select from pg_roles where rolname = '${names.panel}') then
      create role ${panel} nologin;
    end if;
    alter role ${panel} nologin nocreatedb nocreaterole noreplication;
    if me.rolsuper then
      alter role ${migrator} nosuperuser nocreatedb nocreaterole noreplication bypassrls;
      alter role ${app} nosuperuser nocreatedb nocreaterole noreplication nobypassrls;
      alter role ${panel} nosuperuser nobypassrls;
    else
      raise notice 'dockflow rls: not superuser, BYPASSRLS/NOBYPASSRLS attributes left for host provisioning (db:roles)';
    end if;
  else
    raise notice 'dockflow rls: % cannot create roles; host provisioning required (db:roles)', current_user;
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: role provisioning skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;

do $$
begin
  if exists (select from pg_roles where rolname = '${names.app}') then
    execute format('grant connect on database %I to ${app}', current_database());
    grant usage on schema app, auth, system to ${app};
    grant select, insert, update, delete on all tables in schema app, auth, system to ${app};
    grant usage, select, update on all sequences in schema app, auth, system to ${app};
    grant execute on all functions in schema app, auth, system to ${app};
    if exists (select 1 from pg_namespace where nspname = 'dockflow_private') then
      grant usage on schema dockflow_private to ${app};
      grant execute on all functions in schema dockflow_private to ${app};
    end if;
  end if;
  if exists (select from pg_roles where rolname = '${names.migrator}') then
    execute format('grant connect, create on database %I to ${migrator}', current_database());
    grant usage, create on schema app, auth, system to ${migrator};
  end if;
  if exists (select from pg_roles where rolname = '${names.panel}') then
    execute format('grant connect on database %I to ${panel}', current_database());
    grant usage on schema app to ${panel};
    grant select, insert, update, delete on all tables in schema app to ${panel};
    grant usage, select, update on all sequences in schema app to ${panel};
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: grants skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;

do $$
begin
  revoke all on all tables in schema public from public;
  revoke all on all tables in schema app from public;
  revoke all on all tables in schema auth from public;
  revoke all on all tables in schema system from public;
  revoke create on schema public from public;
  revoke create on schema app from public;
  revoke all on schema auth from public;
  revoke all on schema system from public;
exception when insufficient_privilege then
  raise notice 'dockflow rls: public grant revoke skipped (insufficient privilege)';
end $$;

do $$
declare
  t record;
begin
  if exists (select from pg_roles where rolname = '${names.panel}') then
    for t in
      select schemaname, tablename from pg_tables
       where schemaname in ('app', 'auth', 'system') and tablename = any (array[${internal}])
    loop
      execute format('revoke all on table %I.%I from ${panel}', t.schemaname, t.tablename);
    end loop;
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: panel internal-table revoke skipped (insufficient privilege)';
end $$;

do $$
declare
  creator text;
  ns text;
begin
  foreach creator in array array[current_user, '${names.migrator}', '${names.panel}'] loop
    if exists (select from pg_roles where rolname = creator)
       and (creator = current_user
            or exists (select from pg_roles where rolname = current_user and rolsuper)
            or case when exists (select from pg_roles where rolname = creator)
                    then pg_has_role(current_user, creator, 'member') else false end) then
      if exists (select from pg_roles where rolname = '${names.app}') then
        foreach ns in array array['app', 'auth', 'system'] loop
          execute format(
            'alter default privileges for role %I in schema %I grant select, insert, update, delete on tables to ${app}',
            creator, ns);
          execute format(
            'alter default privileges for role %I in schema %I grant usage, select, update on sequences to ${app}',
            creator, ns);
          execute format(
            'alter default privileges for role %I in schema %I grant execute on functions to ${app}',
            creator, ns);
        end loop;
      end if;
      if exists (select from pg_roles where rolname = '${names.panel}') then
        execute format(
          'alter default privileges for role %I in schema app grant select, insert, update, delete on tables to ${panel}',
          creator);
        execute format(
          'alter default privileges for role %I in schema app grant usage, select, update on sequences to ${panel}',
          creator);
      end if;
    end if;
  end loop;
exception when insufficient_privilege then
  raise notice 'dockflow rls: default privileges skipped (insufficient privilege)';
end $$;

do $$
begin
  if exists (select from pg_roles where rolname = '${names.app}')
     and exists (select from pg_roles where rolname = '${names.panel}') then
    if not pg_has_role('${names.app}', '${names.panel}', 'member') then
      grant ${panel} to ${app};
    end if;
  end if;

exception when insufficient_privilege then
  raise notice 'dockflow rls: panel membership grant skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;

do $$
begin
  if exists (select from pg_tables where schemaname = 'app' and tablename = 'workspaces')
     and exists (select from pg_tables where schemaname = 'app' and tablename = 'workspace_members')
     and exists (select from pg_tables where schemaname = 'app' and tablename = 'workspace_invites') then
    drop policy if exists workspaces_owner_all on app.workspaces;
    create policy workspaces_owner_all on app.workspaces as permissive for all to public
      using (owner_id = nullif(current_setting('app.user_id', true), ''))
      with check (owner_id = nullif(current_setting('app.user_id', true), ''));
    drop policy if exists workspaces_owner_transfer on app.workspaces;
    create policy workspaces_owner_transfer on app.workspaces as permissive for update to public
      using (owner_id = nullif(current_setting('app.user_id', true), ''))
      with check (dockflow_private.has_workspace_role(id, owner_id, array['owner']));
    drop policy if exists workspaces_member_select on app.workspaces;
    create policy workspaces_member_select on app.workspaces as permissive for select to public
      using (dockflow_private.has_workspace_role(id, nullif(current_setting('app.user_id', true), ''), null));
    drop policy if exists workspace_members_self_select on app.workspace_members;
    create policy workspace_members_self_select on app.workspace_members as permissive for select to public
      using (user_id = nullif(current_setting('app.user_id', true), ''));
    drop policy if exists workspace_members_admin_all on app.workspace_members;
    create policy workspace_members_admin_all on app.workspace_members as permissive for all to public
      using (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']))
      with check (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']));
    drop policy if exists workspace_members_self_insert on app.workspace_members;
    create policy workspace_members_self_insert on app.workspace_members as permissive for insert to public
      with check (user_id = nullif(current_setting('app.user_id', true), '') and (
        exists (select 1 from app.workspaces w
                 where w.id = workspace_id and w.owner_id = nullif(current_setting('app.user_id', true), ''))
        or exists (select 1 from app.workspace_invites i
                    where i.workspace_id = workspace_members.workspace_id
                      and i.accepted_by = nullif(current_setting('app.user_id', true), '')
                      and i.accepted_at is not null)
      ));
    drop policy if exists workspace_invites_admin_all on app.workspace_invites;
    create policy workspace_invites_admin_all on app.workspace_invites as permissive for all to public
      using (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']))
      with check (dockflow_private.has_workspace_role(workspace_id, nullif(current_setting('app.user_id', true), ''), array['owner', 'admin']));
    drop policy if exists workspace_invites_token_select on app.workspace_invites;
    create policy workspace_invites_token_select on app.workspace_invites as permissive for select to public
      using (token_hash = nullif(current_setting('app.invite_token_hash', true), ''));
    drop policy if exists workspace_invites_token_claim on app.workspace_invites;
    create policy workspace_invites_token_claim on app.workspace_invites as permissive for update to public
      using (token_hash = nullif(current_setting('app.invite_token_hash', true), ''))
      with check (token_hash = nullif(current_setting('app.invite_token_hash', true), ''));
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: policy recreation skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;


do $$
declare
  me_super boolean;
begin
  select rolsuper into me_super from pg_roles where rolname = current_user;
  if exists (select from pg_roles where rolname = '${names.app}') then
    alter role ${app} set timezone = 'UTC';
    if me_super then
      alter role ${app} set log_min_duration_statement = '${slowLog}';
    end if;
  end if;
  if exists (select from pg_roles where rolname = '${names.migrator}') then
    alter role ${migrator} set timezone = 'UTC';
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: role settings skipped (insufficient privilege)';
end $$;

do $$
declare
  helper_bypasses boolean;
  t text;
begin
  select coalesce(bool_or(r.rolsuper or r.rolbypassrls), false) into helper_bypasses
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    join pg_roles r on r.oid = p.proowner
   where n.nspname = 'dockflow_private' and p.proname = 'has_workspace_role';
  if helper_bypasses then
    foreach t in array array['workspaces', 'workspace_members', 'workspace_invites'] loop
      if exists (select from pg_tables where schemaname = 'app' and tablename = t) then
        execute format('alter table app.%I enable row level security', t);
        execute format('alter table app.%I force row level security', t);
      end if;
    end loop;
  else
    raise notice 'dockflow rls: FORCE skipped until the membership helper is owned by a BYPASSRLS role (db:roles transfers ownership to the migrator)';
  end if;
exception when insufficient_privilege then
  raise notice 'dockflow rls: FORCE skipped (insufficient privilege); host provisioning required (db:roles)';
end $$;
`;
}

export const DEFAULT_RLS_ROLE_NAMES: RlsRoleNames = {
  migrator: 'dockflow_migrator',
  app: 'dockflow_app',
  panel: 'dockflow_panel',
};
