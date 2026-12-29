import { getPool } from '@dockflow/client/db/index';
import { TRPCError } from '@trpc/server';
import { hostProcedure } from '../procedure';
import { classifyRlsEnforcement } from './classify-rls-enforcement';
import { classifyRoleHealth } from './classify-role-health';
import { collectRlsEnforcementFacts } from './collect-rls-enforcement-facts';
import { connectionUrlUser } from './connection-url-user';
import { base } from './database-inputs';
import { resolveRlsEnforcement } from './resolve-rls-enforcement';

/**
 * Migrator/app/panel role-separation health for the built-in Postgres
 * (.agents/notes/requirements/database.md §5) plus the RLS enforcement
 * switch state (§15: mode, enforced or the exact blockers). Host-access
 * only: role attributes are infrastructure detail. Saved connections
 * return `applicable: false` — their role model belongs to that
 * server, not Dockflow's deployment. Read-only catalog queries;
 * passwords/URLs never leave the server.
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
    const facts = await collectRlsEnforcementFacts(pool, process.env);
    const health = classifyRoleHealth({
      current: facts.current,
      migrator: facts.migrator,
      app: facts.app,
      panel: facts.panel,
      ownedTables: facts.ownedTables,
      totalTables: facts.totalTables,
      migrationUrlUser: connectionUrlUser(process.env.MIGRATION_DATABASE_URL),
      appUrlUser: connectionUrlUser(process.env.DATABASE_URL),
    });
    const enforcement = classifyRlsEnforcement(facts, resolveRlsEnforcement(process.env));
    return {
      applicable: true as const,
      database: facts.database,
      serverVersion: facts.serverVersion,
      sessionUser: facts.sessionUser,
      current: facts.current,
      migrator: facts.migrator,
      app: facts.app,
      panel: facts.panel,
      ownedTables: facts.ownedTables,
      totalTables: facts.totalTables,
      tablesWithoutDml: facts.tablesWithoutDml,
      panelMember: facts.panelMember,
      rlsTables: facts.rlsTables,
      enforcement,
      migrationUrlConfigured: Boolean(process.env.MIGRATION_DATABASE_URL),
      ...health,
    };
  }),
};
