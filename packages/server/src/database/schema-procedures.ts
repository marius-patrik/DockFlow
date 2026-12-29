import { z } from 'zod';
import { hostProcedure } from '../procedure';
import { assertTableAccessible } from './assert-table-accessible';
import { base, columnInput, schemaTable } from './database-inputs';
import { resolveDatabaseDriver } from './resolve-database-driver';

export const databaseSchemaProcedures = {
  createTable: hostProcedure
    .input(
      base.extend({
        schema: z.string().min(1),
        name: z.string().min(1).max(63),
        columns: z.array(columnInput).min(1).max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.name);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      await driver.createTable(input.schema, input.name, input.columns);
      return { ok: true as const };
    }),

  dropTable: hostProcedure
    .input(schemaTable.extend({ cascade: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      await driver.dropTable(input.schema, input.table, input.cascade);
      return { ok: true as const };
    }),

  renameTable: hostProcedure
    .input(schemaTable.extend({ newName: z.string().min(1).max(63) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      await assertTableAccessible(ctx.session.user, input.connectionId, input.newName);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      await driver.renameTable(input.schema, input.table, input.newName);
      return { ok: true as const };
    }),

  truncateTable: hostProcedure
    .input(schemaTable.extend({ cascade: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      await driver.truncateTable(input.schema, input.table, input.cascade);
      return { ok: true as const };
    }),

  addColumn: hostProcedure
    .input(schemaTable.extend({ column: columnInput }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      await driver.addColumn(input.schema, input.table, input.column);
      return { ok: true as const };
    }),

  dropColumn: hostProcedure
    .input(schemaTable.extend({ column: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      await driver.dropColumn(input.schema, input.table, input.column);
      return { ok: true as const };
    }),

  renameColumn: hostProcedure
    .input(
      schemaTable.extend({
        column: z.string().min(1),
        newName: z.string().min(1).max(63),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      await driver.renameColumn(input.schema, input.table, input.column, input.newName);
      return { ok: true as const };
    }),
};
