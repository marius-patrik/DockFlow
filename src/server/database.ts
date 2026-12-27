import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { dbConnections, userSettings } from '../db/schema';
import { jsonValueInput } from './bounded-json';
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
import { requireHostAccess } from './host-access';
import { activeHost } from './hosts/active-host';
import { ensureDbForward, isLoopbackDbHost } from './hosts/db-forward';
import { fetchRemoteToCache } from './hosts/remote-source';
import { isPercyOwner } from './percy';
import { hostProcedure, protectedProcedure, requireDb, t } from './procedure';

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

/**
 * App-internal tables in the built-in database (auth, keychain, saved
 * connection passwords, per-user app data). Hidden from the Database
 * panel by default — a fresh account must not enumerate or read them
 * (audit 2026-12-27, Broken #8). Reveal requires BOTH the machine-owner
 * account (same rule as the Percy bridge: PERCY_BRIDGE_EMAIL or first
 * registered user) AND the explicit `database.showInternalTables`
 * setting read server-side from stored settings — the setting alone is
 * self-settable through the generic settings router, so it must never
 * be sufficient on its own (code review 2026-12-27, critical #3).
 * Raw SQL on the built-in connection additionally runs under the
 * restricted `dockflow_panel` role whenever internal tables are not
 * revealed, so the guard holds against arbitrary SQL, not just the
 * table-shaped endpoints.
 */
export const INTERNAL_TABLES = new Set([
  'user',
  'session',
  'account',
  'verification',
  'keychain_vaults',
  'keychain_items',
  'github_connections',
  'db_connections',
  'clipboard_items',
  'browser_history',
  'browser_bookmarks',
  'browser_downloads',
  'browser_sessions',
  'document_states',
  'pdf_annotations',
  'layouts',
  'user_settings',
  'conversations',
  'chat_messages',
  'diagrams',
  'blender_scenes',
  'presentations',
  'sheet_workbooks',
  'cad_designs',
  'music_tracks',
  'music_playlists',
  'music_acquisitions',
  'music_queue',
  'music_history',
  'music_stations',
  'music_podcasts',
  'music_podcast_episodes',
  'music_podcast_bookmarks',
  'video_library_items',
  'video_playlists',
  'video_bookmarks',
  'ssh_hosts',
  'user_active_host',
]);

export function isInternalTable(table: string): boolean {
  return INTERNAL_TABLES.has(table.toLowerCase());
}

interface SessionUser {
  id: string;
  email: string;
}

async function internalTablesRevealed(user: SessionUser): Promise<boolean> {
  if (!(await isPercyOwner(user))) return false;
  const db = requireDb();
  const [row] = await db
    .select()
    .from(userSettings)
    .where(eq(userSettings.userId, user.id))
    .limit(1);
  const data = row?.data as Record<string, unknown> | undefined;
  return data?.['database.showInternalTables'] === true;
}

/** Block direct access to internal tables on the built-in connection. */
async function assertTableAccessible(
  user: SessionUser,
  connectionId: number | null | undefined,
  table: string,
): Promise<void> {
  if (connectionId || !isInternalTable(table)) return;
  if (await internalTablesRevealed(user)) return;
  throw new TRPCError({
    code: 'FORBIDDEN',
    message:
      'App-internal tables are hidden. The machine-owner account can reveal them with "Show app-internal tables" in Settings.',
  });
}

/**
 * SSH slice 4: on a selected SSH host, a loopback Postgres/MySQL
 * connection is that host's database, reached through an ssh -L
 * forward; a SQLite file path is a file on that host, materialised
 * to a local snapshot cache (writes land in the snapshot). Local and
 * non-loopback connections keep the direct path.
 */
async function routedConfig(
  userId: string,
  config: ConnectionConfig,
): Promise<{ config: ConnectionConfig; cacheSuffix: string }> {
  const host = await activeHost(userId);
  if (host.kind !== 'ssh') return { config, cacheSuffix: 'local' };
  if (config.engine === 'sqlite') {
    if (!config.filePath) return { config, cacheSuffix: `ssh:${host.id}` };
    const fetched = await fetchRemoteToCache(host, config.filePath, {
      cacheDir: path.join(process.cwd(), 'data', 'db-cache'),
      maxBytes: 2 * 1024 * 1024 * 1024,
    });
    return {
      config: { ...config, filePath: fetched.abs },
      cacheSuffix: `ssh:${host.id}:${fetched.mtimeMs}:${fetched.size}`,
    };
  }
  if (!isLoopbackDbHost(config.host)) return { config, cacheSuffix: 'direct' };
  const remotePort = config.port ?? (config.engine === 'mysql' ? 3306 : 5432);
  const localPort = await ensureDbForward(userId, host, remotePort);
  return {
    config: { ...config, host: '127.0.0.1', port: localPort },
    cacheSuffix: `ssh:${host.id}:${localPort}`,
  };
}

async function resolveDriver(userId: string, id: number | null | undefined): Promise<Driver> {
  if (!id) return builtinPostgresDriver();
  const row = await ownedConnection(userId, id);
  const routed = await routedConfig(userId, configOf(row));
  return cachedDriver(`${row.id}:${row.updatedAt.getTime()}:${routed.cacheSuffix}`, routed.config);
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

    create: hostProcedure.input(connectionDraft).mutation(async ({ ctx, input }) => {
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

    update: hostProcedure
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

    delete: hostProcedure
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

    test: hostProcedure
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
          const routed = await routedConfig(ctx.session.user.id, {
            engine: input.draft.engine,
            host: input.draft.host,
            port: input.draft.port,
            database: input.draft.database,
            username: input.draft.username,
            password: input.draft.password,
            ssl: input.draft.ssl,
            filePath: input.draft.filePath,
          });
          const driver = createDriver(routed.config);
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
      const tables = await driver.tables(input.schema);
      if (input.connectionId) return { tables, hiddenInternal: 0 };
      if (await internalTablesRevealed(ctx.session.user)) {
        return { tables, hiddenInternal: 0 };
      }
      const visible = tables.filter((table) => !isInternalTable(table.name));
      return { tables: visible, hiddenInternal: tables.length - visible.length };
    }),

  table: protectedProcedure.input(schemaTable).query(async ({ ctx, input }) => {
    await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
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
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      return driver.rows(input);
    }),

  insertRow: hostProcedure
    .input(schemaTable.extend({ values: z.record(z.string().min(1).max(128), jsonValueInput) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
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
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      return driver.updateRow(input.schema, input.table, input.pk, input.values);
    }),

  deleteRow: hostProcedure
    .input(schemaTable.extend({ pk: z.record(z.string().min(1).max(128), jsonValueInput) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      return driver.deleteRow(input.schema, input.table, input.pk);
    }),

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
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.createTable(input.schema, input.name, input.columns);
      return { ok: true as const };
    }),

  dropTable: hostProcedure
    .input(schemaTable.extend({ cascade: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.dropTable(input.schema, input.table, input.cascade);
      return { ok: true as const };
    }),

  renameTable: hostProcedure
    .input(schemaTable.extend({ newName: z.string().min(1).max(63) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      await assertTableAccessible(ctx.session.user, input.connectionId, input.newName);
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.renameTable(input.schema, input.table, input.newName);
      return { ok: true as const };
    }),

  truncateTable: hostProcedure
    .input(schemaTable.extend({ cascade: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.truncateTable(input.schema, input.table, input.cascade);
      return { ok: true as const };
    }),

  addColumn: hostProcedure
    .input(schemaTable.extend({ column: columnInput }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.addColumn(input.schema, input.table, input.column);
      return { ok: true as const };
    }),

  dropColumn: hostProcedure
    .input(schemaTable.extend({ column: z.string().min(1) }))
    .mutation(async ({ ctx, input }) => {
      await assertTableAccessible(ctx.session.user, input.connectionId, input.table);
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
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
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
      await driver.renameColumn(input.schema, input.table, input.column, input.newName);
      return { ok: true as const };
    }),

  query: protectedProcedure
    .input(base.extend({ sql: z.string().min(1).max(100_000), readOnly: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      // Write SQL is host access; read-only SQL stays open to every
      // signed-in account (docs/plans/host-access.md).
      if (!input.readOnly) await requireHostAccess(ctx.session.user.id);
      const driver = await resolveDriver(ctx.session.user.id, input.connectionId);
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
});
