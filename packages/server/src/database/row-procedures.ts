import { z } from 'zod';
import { jsonValueInput } from '../bounded-json';
import { hostProcedure } from '../procedure';
import { assertTableAccessible } from './assert-table-accessible';
import { schemaTable } from './database-inputs';
import { resolveDatabaseDriver } from './resolve-database-driver';

export const databaseRowProcedures = {
  insertRow: hostProcedure
    .input(schemaTable.extend({ values: z.record(z.string().min(1).max(128), jsonValueInput) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      return driver.insertRow(input.schema, input.table, input.values);
    }),

  updateRow: hostProcedure
    .input(
      schemaTable.extend({
        pk: z.record(z.string().min(1).max(128), jsonValueInput),
        values: z.record(z.string().min(1).max(128), jsonValueInput),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      return driver.updateRow(input.schema, input.table, input.pk, input.values);
    }),

  deleteRow: hostProcedure
    .input(schemaTable.extend({ pk: z.record(z.string().min(1).max(128), jsonValueInput) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDatabaseDriver(ctx.session.user.id, input.connectionId);
      return driver.deleteRow(input.schema, input.table, input.pk);
    }),
};
