import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { dbConnections } from '../db/schema';
import {
  builtinPostgresDriver,
  type ConnectionConfig,
  cachedDriver,
  createDriver,
  type Driver,
  decryptPassword,
  encryptPassword,
  evictDriver,
  MAX_LIMIT,
} from './db-drivers';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * Database client backend: built-in Dockflow Postgres plus saved
 * Postgres/MySQL/SQLite connections (see db-drivers.ts). Every procedure
 * takes an optional connectionId; null/absent = built-in database.
 */

const ALL_COLUMN_TYPES = [
  'text',
  'varchar',
  'integer',
  'bigint',
  'boolean',
  'timestamptz',
  'datetime',
  'date',
  'numeric',
  'decimal',
  'real',
  'blob',
  'uuid',
  'jsonb',
  'json',
  'serial',
  'bigserial',
] as const;

const columnInput = z.object({
  name: z.string().min(1).max(63),
  type: z.enum(ALL_COLUMN_TYPES),
  nullable: z.boolean().default(true),
  primaryKey: z.boolean().default(false),
  default: z.string().max(500).optional(),
});

const connectionId = z.number().int().positive().nullable().optional();
const base = z.object({ connectionId });
const schemaTable = base.extend({ schema: z.string().min(1), table: z.string().min(1) });

const connectionDraft = z.object({
  name: z.string().min(1).max(100),
  engine: z.enum(['postgres', 'mysql', 'sqlite']),
  host: z.string().max(255).nullable().optional(),
  port: z.number().int().min(1).max(65535).nullable().optional(),
  database: z.string().max(255).nullable().optional(),
  username: z.string().max(255).nullable().optional(),
  /** Plaintext on the way in only; empty/undefined on update keeps the old one. */
  password: z.string().max(1000).nullable().optional(),
  ssl: z.boolean().default(false),
  filePath: z.string().max(500).nullable().optional(),
});

type ConnectionRow = typeof dbConnections.$inferSelect;

function publicConnection(row: ConnectionRow) {
  return {
    id: row.id,
    name: row.name,
    engine: row.engine as ConnectionConfig['engine'],
    host: row.host,
    port: row.port,
    database: row.database,
    username: row.username,
    hasPassword: Boolean(row.passwordEncrypted),
    ssl: row.ssl,
    filePath: row.filePath,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

function configOf(row: ConnectionRow): ConnectionConfig {
  return {
    engine: row.engine as ConnectionConfig['engine'],
    host: row.host,
    port: row.port,
    database: row.database,
    username: row.username,
    password: row.passwordEncrypted ? decryptPassword(row.passwordEncrypted) : null,
    ssl: row.ssl,
    filePath: row.filePath,
  };
}

async function ownedConnection(userId: string, id: number): Promise<ConnectionRow> {
  const db = requireDb();
  const [row] = await db
    .select()
    .from(dbConnections)
    .where(and(eq(dbConnections.id, id), eq(dbConnections.userId, userId)))
    .limit(1);
  if (!row) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Connection not found' });
  }
  return row;
}

async function resolveDriver(userId: string, id: number | null | undefined): Promise<Driver> {
  if (!id) return builtinPostgresDriver();
  const row = await ownedConnection(userId, id);
  return cachedDriver(`${row.id}:${row.updatedAt.getTime()}`, configOf(row));
}

export const databaseRouter = t.router({
  connections: t.router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(dbConnections)
        .where(eq(dbConnections.userId, ctx.session.user.id))
        .orderBy(dbConnections.name);
      return { connections: rows.map(publicConnection) };
    }),

    create: protectedProcedure.input(connectionDraft).mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(dbConnections)
        .values({
          userId: ctx.session.user.id,
          name: input.name,
          engine: input.engine,
          host: input.host ?? null,
          port: input.port ?? null,
          database: input.database ?? null,
          username: input.username ?? null,
          passwordEncrypted: input.password ? encryptPassword(input.password) : null,
          ssl: input.ssl,
          filePath: input.filePath ?? null,
        })
        .returning();
      return { connection: publicConnection(row) };
    }),

    update: protectedProcedure
      .input(connectionDraft.extend({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        await ownedConnection(ctx.session.user.id, input.id);
        const [row] = await db
          .update(dbConnections)
          .set({
            name: input.name,
            engine: input.engine,
            host: input.host ?? null,
            port: input.port ?? null,
            database: input.database ?? null,
            username: input.username ?? null,
            ...(input.password ? { passwordEncrypted: encryptPassword(input.password) } : {}),
            ssl: input.ssl,
            filePath: input.filePath ?? null,
            updatedAt: new Date(),
          })
          .where(and(eq(dbConnections.id, input.id), eq(dbConnections.userId, ctx.session.user.id)))
          .returning();
        await evictDriver(`${input.id}:`);
        return { connection: publicConnection(row) };
      }),

    delete: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        await ownedConnection(ctx.session.user.id, input.id);
        await db
          .delete(dbConnections)
          .where(
            and(eq(dbConnections.id, input.id), eq(dbConnections.userId, ctx.session.user.id)),
          );
        await evictDriver(`${input.id}:`);
        return { ok: true as const };
      }),

    test: protectedProcedure
      .input(
        z.union([
          z.object({ id: z.number().int().positive() }),
          z.object({ draft: connectionDraft }),
        ]),
      )
      .mutation(async ({ ctx, input }) => {
        const started = performance.now();
        if ('id' in input) {
          const driver = await resolveDriver(ctx.session.user.id, input.id);
          await driver.test();
        } else {
          const driver = createDriver({
            engine: input.draft.engine,
            host: input.draft.host,
            port: input.draft.port,
            database: input.draft.database,
            username: input.draft.username,
            password: input.draft.password,
            ssl: input.draft.ssl,
            filePath: input.draft.filePath,
          });
          try {
            await driver.test();
          } finally {
            await driver.close().catch(() => undefined);
          }
        }
        return { ok: true as const, durationMs: Math.round(performance.now() - started) };
      }),
  }),

  schemas: protectedProcedure.input(base).query(async ({ ctx, input }) => {
    const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
    return { schemas: await driver.schemas(), engine: driver.engine };
  }),

  tables: protectedProcedure
    .input(base.extend({ schema: z.string().min(1) }))
    .query(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      return { tables: await driver.tables(input.schema) };
    }),

  table: protectedProcedure.input(schemaTable).query(async ({ ctx, input }) => {
    const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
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
      }),
    )
    .query(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      return driver.rows(input);
    }),

  insertRow: protectedProcedure
    .input(schemaTable.extend({ values: z.record(z.string(), z.unknown()) }))
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      return driver.insertRow(input.schema, input.table, input.values);
    }),

  updateRow: protectedProcedure
    .input(
      schemaTable.extend({
        pk: z.record(z.string(), z.unknown()),
        values: z.record(z.string(), z.unknown()),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      return driver.updateRow(input.schema, input.table, input.pk, input.values);
    }),

  deleteRow: protectedProcedure
    .input(schemaTable.extend({ pk: z.record(z.string(), z.unknown()) }))
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      return driver.deleteRow(input.schema, input.table, input.pk);
    }),

  createTable: protectedProcedure
    .input(
      base.extend({
        schema: z.string().min(1),
        name: z.string().min(1).max(63),
        columns: z.array(columnInput).min(1).max(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.createTable(input.schema, input.name, input.columns);
      return { ok: true as const };
    }),

  dropTable: protectedProcedure
    .input(schemaTable.extend({ cascade: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.dropTable(input.schema, input.table, input.cascade);
      return { ok: true as const };
    }),

  renameTable: protectedProcedure
    .input(schemaTable.extend({ newName: z.string().min(1).max(63) }))
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.renameTable(input.schema, input.table, input.newName);
      return { ok: true as const };
    }),

  truncateTable: protectedProcedure
    .input(schemaTable.extend({ cascade: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.truncateTable(input.schema, input.table, input.cascade);
      return { ok: true as const };
    }),

  addColumn: protectedProcedure
    .input(schemaTable.extend({ column: columnInput }))
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.addColumn(input.schema, input.table, input.column);
      return { ok: true as const };
    }),

  dropColumn: protectedProcedure
    .input(schemaTable.extend({ column: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.dropColumn(input.schema, input.table, input.column);
      return { ok: true as const };
    }),

  renameColumn: protectedProcedure
    .input(
      schemaTable.extend({
        column: z.string().min(1),
        newName: z.string().min(1).max(63),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.renameColumn(input.schema, input.table, input.column, input.newName);
      return { ok: true as const };
    }),

  query: protectedProcedure
    .input(base.extend({ sql: z.string().min(1).max(100_000), readOnly: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      return driver.query(input.sql, input.readOnly);
    }),
});
