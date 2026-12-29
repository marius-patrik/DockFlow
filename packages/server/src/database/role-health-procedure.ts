import { getPool } from '@dockflow/client/db/index';
import { TRPCError } from '@trpc/server';
import { hostProcedure } from '../procedure';
import { classifyRoleHealth } from './classify-role-health';
import { configuredRoleNames } from './configured-role-names';
import { connectionUrlUser } from './connection-url-user';
import { base } from './database-inputs';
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
  if (!row) {
    return {
      name,
      exists: false,
      canLogin: false,
      superuser: false,
      bypassRls: false,
      createRole: false,
      createDb: false,
      replication: false,
    };
  }
  return {
    name,
    exists: true,
    canLogin: row.rolcanlogin,
    superuser: row.rolsuper,
    bypassRls: row.rolbypassrls,
    createRole: row.rolcreaterole,
    createDb: row.rolcreatedb,
    replication: row.rolreplication,
  };
}

/**
 * Migrator/app/panel role-separation health for the built-in Postgres
 * (.agents/notes/requirements/database.md §5). Host-access only: role attributes are
 * infrastructure detail. Saved connections return `applicable: false` —
 * their role model belongs to that server, not Dockflow's deployment.
 * Read-only catalog queries; passwords/URLs never leave the server.
 */
export const databaseRoleHealthProcedure = {
  roleHealth: hostProcedure.input(base).query(async ({ input }) => {
    if (input.connectionId) return { applicable: false as const };
    const pool = getPool();
    if (!pool) {
      throw new TRPCError({
        code: 'SERVICE_UNAVAILABLE',
        message: 'DATABASE_URL is not configured',
      });
    }
    const names = configuredRoleNames(process.env);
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
        where relnamespace = 'public'::regnamespace and relkind in ('r', 'p')`,
    );
    const ownedTables = Number(ownership.rows[0]?.owned ?? 0);
    const totalTables = Number(ownership.rows[0]?.total ?? 0);
    const current = attrsOf(currentName, byName.get(currentName));
    const migrator = attrsOf(names.migrator, byName.get(names.migrator));
    const app = attrsOf(names.app, byName.get(names.app));
    const panel = attrsOf(names.panel, byName.get(names.panel));
    const health = classifyRoleHealth({
      current,
      migrator,
      app,
      panel,
      ownedTables,
      totalTables,
      migrationUrlUser: connectionUrlUser(process.env.MIGRATION_DATABASE_URL),
      appUrlUser: connectionUrlUser(process.env.DATABASE_URL),
    });
    return {
      applicable: true as const,
      database: identity.rows[0]?.database ?? '',
      serverVersion: identity.rows[0]?.server_version ?? '',
      sessionUser: identity.rows[0]?.session_user ?? '',
      current,
      migrator,
      app,
      panel,
      ownedTables,
      totalTables,
      migrationUrlConfigured: Boolean(process.env.MIGRATION_DATABASE_URL),
      ...health,
    };
  }),
};
