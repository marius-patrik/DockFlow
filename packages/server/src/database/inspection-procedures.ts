import { ROW_FILTER_OPERATORS } from '@dockflow/client/lib/panel-ux/row-filter-condition';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { MAX_LIMIT } from '../db-drivers';
import { protectedProcedure } from '../procedure';
import { assertTableAccessible } from './assert-table-accessible';
import { base, schemaTable } from './database-inputs';
import { internalTablesRevealed } from './internal-tables-revealed';
import { isInternalTable } from './is-internal-table';
import { resolveDatabaseDriver } from './resolve-database-driver';

export const databaseInspectionProcedures = {
  schemas: protectedProcedure.input(base).query(async ({ ctx, input }) => {
    const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
    return { schemas: await driver.schemas(), engine: driver.engine };
  }),

  tables: protectedProcedure
    .input(base.extend({ schema: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      const tables = await driver.tables(input.schema);
      if (input.connectionId) return { tables, hiddenInternal: 0 };
      if (await internalTablesRevealed(ctx.session.user)) {
        return { tables, hiddenInternal: 0 };
      }
      const visible = tables.filter((table) => !isInternalTable(table.name));
      return { tables: visible, hiddenInternal: tables.length - visible.length };
    }),

  // ER diagram source (§20 Database): every visible table in the schema
  // with its columns (primary/foreign keys included), capped so a huge
  // schema cannot fan out into unbounded metadata queries. Internal
  // tables follow the same reveal rule as the tables list.
  erDiagram: protectedProcedure
    .input(base.extend({ schema: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      const all = await driver.tables(input.schema);
      const revealed =
        Boolean(input.connectionId) || (await internalTablesRevealed(ctx.session.user));
      const visible = revealed ? all : all.filter((table) => !isInternalTable(table.name));
      const capped = visible.slice(0, 100);
      const tables = await Promise.all(
        capped.map(async (entry) => {
          const detail = await driver.table(input.schema, entry.name);
          return { name: entry.name, type: entry.type, columns: detail.columns };
        }),
      );
      return { tables, truncated: visible.length > capped.length, totalTables: visible.length };
    }),

  table: protectedProcedure.input(schemaTable).query(async ({ ctx, input }) => {
    await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
    const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
    return driver.table(input.schema, input.table);
  }),

  rows: protectedProcedure
    .input(
      schemaTable.extend({
        limit: z.number().int().min(1).max(MAX_LIMIT).default(50),
        offset: z.number().int().min(0).default(0),
        orderBy: z.string().optional(),
        orderDir: z.enum(['asc', 'desc']).default('asc'),
        filter: z.string().max(500).optional(),
        conditions: z
          .array(
            z.object({
              column: z.string().min(1).max(128),
              operator: z.enum(ROW_FILTER_OPERATORS),
              value: z.string().max(500).optional(),
            }),
          )
          .max(20)
          .optional(),
        rawWhere: z.string().max(2000).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      // Raw WHERE can carry a subquery; on the built-in database that
      // would reach app-internal tables, so it needs the same reveal
      // as direct internal-table access. Own connections are the
      // user's database and unrestricted.
      if (
        input.rawWhere?.trim() &&
        !input.connectionId &&
        !(await internalTablesRevealed(ctx.session.user))
      ) {
        throw new TRPCError({
          code: 'FORBIDDEN',
          message:
            'Raw WHERE is unavailable on the built-in database while app-internal tables are hidden. Use filter conditions, or reveal internal tables in Settings.',
        });
      }
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      return driver.rows(input);
    }),
};
