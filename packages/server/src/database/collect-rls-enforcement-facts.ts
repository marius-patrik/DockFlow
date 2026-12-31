import type { Pool } from 'pg';
import { configuredRoleNames } from './configured-role-names';
import { RLS_TABLES, type RlsEnforcementFacts } from './rls-enforcement-types';
import type { RoleAttrs } from './role-health-types';

interface RoleRow {
  rolname: string;
  rolcanlogin: boolean;
  rolsuper: boolean;
  rolbypassrls: boolean;
  rolcreaterole: boolean;
  rolcreatedb: boolean;
  rolreplication: boolean;
}

function attrsOf(name: string, row: RoleRow | undefined): RoleAttrs {
  return {
    name,
    exists: Boolean(row),
    canLogin: row?.rolcanlogin ?? false,
    superuser: row?.rolsuper ?? false,
    bypassRls: row?.rolbypassrls ?? false,
    createRole: row?.rolcreaterole ?? false,
    createDb: row?.rolcreatedb ?? false,
    replication: row?.rolreplication ?? false,
  };
}

export interface RlsFactsWithIdentity extends RlsEnforcementFacts {
  database: string;
  serverVersion: string;
  sessionUser: string;
}

/**
 * Read-only catalog facts for role separation + RLS enforcement
 * (database.md §5/§15): who the app pool connected as, the configured
 * migrator/app/panel roles, table ownership, app DML coverage, panel
 * membership and ENABLE/FORCE/policy state of the workspace tables.
 * Passwords and connection URLs never enter the result.
 */
export async function collectRlsEnforcementFacts(
  pool: Pool,
  env: Record<string, string | undefined>,
): Promise<RlsFactsWithIdentity> {
  const names = configuredRoleNames(env);
  const identity = await pool.query<{
    current_user: string;
    session_user: string;
    database: string;
    server_version: string;
  }>(
    `select current_user, session_user, current_database() as database,
            current_setting('server_version') as server_version`,
  );
  const currentName = identity.rows[0]?.current_user ?? '';
  const wanted = [...new Set([currentName, names.migrator, names.app, names.panel])];
  const roles = await pool.query<RoleRow>(
    `select rolname, rolcanlogin, rolsuper, rolbypassrls, rolcreaterole,
            rolcreatedb, rolreplication
       from pg_roles where rolname = any($1)`,
    [wanted],
  );
  const byName = new Map(roles.rows.map((row) => [row.rolname, row]));
  const ownership = await pool.query<{ owned: string; total: string }>(
    `select count(*) filter (where pg_get_userbyid(relowner) = current_user) as owned,
            count(*) as total
       from pg_class
      where relnamespace in (select oid from pg_namespace where nspname in ('app','auth','system')) and relkind in ('r', 'p')`,
  );
  const dml = await pool.query<{ relname: string }>(
    `select relname from pg_class
      where relnamespace in (select oid from pg_namespace where nspname in ('app','auth','system')) and relkind in ('r', 'p')
        and not (
          has_table_privilege(current_user, oid, 'select')
          and has_table_privilege(current_user, oid, 'insert')
          and has_table_privilege(current_user, oid, 'update')
          and has_table_privilege(current_user, oid, 'delete')
        )
      order by relname`,
  );
  const panel = attrsOf(names.panel, byName.get(names.panel));
  const membership = panel.exists
    ? await pool.query<{ member: boolean }>(
        `select pg_has_role(current_user, $1, 'member') as member`,
        [names.panel],
      )
    : null;
  const rls = await pool.query<{
    relname: string;
    relrowsecurity: boolean;
    relforcerowsecurity: boolean;
    policies: string;
  }>(
    `select c.relname, c.relrowsecurity, c.relforcerowsecurity,
            (select count(*) from pg_policy p where p.polrelid = c.oid) as policies
       from pg_class c
      where c.relnamespace in (select oid from pg_namespace where nspname in ('app','auth','system')) and c.relname = any($1)`,
    [[...RLS_TABLES]],
  );
  const rlsByName = new Map(rls.rows.map((row) => [row.relname, row]));

  return {
    current: attrsOf(currentName, byName.get(currentName)),
    migrator: attrsOf(names.migrator, byName.get(names.migrator)),
    app: attrsOf(names.app, byName.get(names.app)),
    panel,
    ownedTables: Number(ownership.rows[0]?.owned ?? 0),
    totalTables: Number(ownership.rows[0]?.total ?? 0),
    tablesWithoutDml: dml.rows.map((row) => row.relname),
    panelMember: membership?.rows[0]?.member ?? false,
    rlsTables: RLS_TABLES.map((name) => {
      const row = rlsByName.get(name);
      return {
        name,
        exists: Boolean(row),
        enabled: row?.relrowsecurity ?? false,
        forced: row?.relforcerowsecurity ?? false,
        policies: Number(row?.policies ?? 0),
      };
    }),
    database: identity.rows[0]?.database ?? '',
    serverVersion: identity.rows[0]?.server_version ?? '',
    sessionUser: identity.rows[0]?.session_user ?? '',
  };
}
