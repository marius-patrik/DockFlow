import { z } from 'zod';
import { protectedProcedure } from '../procedure';
import { requireHostAccess } from '../require-host-access';
import { base } from './database-inputs';
import { INTERNAL_TABLES } from './internal-tables';
import { internalTablesRevealed } from './internal-tables-revealed';
import { resolveDatabaseDriver } from './resolve-database-driver';

export const databaseQueryProcedure = {
  query: protectedProcedure
    .input(base.extend({ sql: z.string().min(1).max(100_000), readOnly: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      // Write SQL is host access; read-only SQL stays open to every
      // signed-in account (.agents/requirements/host-access.md).
      if (!input.readOnly) await requireHostAccess(ctx.session.user.id);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      // Built-in connection + internal tables not revealed: raw SQL runs
      // under the restricted panel role (single statement), so internal
      // tables are unreachable by construction, in read-only and write
      // mode alike. Saved external connections use the user's own
      // credentials and are unaffected.
      const hideInternal = !input.connectionId && !(await internalTablesRevealed(ctx.session.user));
      return driver.query(input.sql, input.readOnly, {
        hideInternalTables: hideInternal ? INTERNAL_TABLES : undefined,
      });
    }),
};
