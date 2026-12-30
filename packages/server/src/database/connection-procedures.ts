import { dbConnections } from '@dockflow/client/db/schema';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, gt, or } from 'drizzle-orm';
import { z } from 'zod';
import { createDriver, encryptPassword, evictDriver } from '../db-drivers';
import { hostProcedure, protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { connectionDraft } from './database-inputs';
import { dbConnectionsKeysetPage } from './db-connections-keyset-page';
import { decodeDbConnectionCursor } from './decode-db-connection-cursor';
import { ownedConnection } from './owned-connection';
import { publicConnection } from './public-connection';
import { resolveDatabaseDriver } from './resolve-database-driver';
import { routeConnectionConfig } from './route-connection-config';

export const databaseConnectionProcedures = t.router({
  list: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (name, id) asc (database.md §22):
      // the name ordering the panel shows, with the id tie-break
      // for same-name connections and no OFFSET, so concurrent
      // inserts cannot shift a page. Malformed cursors fail
      // closed, never restart at page one.
      const limit = input?.limit ?? 100;
      let cursor: { name: string; id: number } | null = null;
      if (input?.cursor) {
        try {
          cursor = decodeDbConnectionCursor(input.cursor);
        } catch {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
        }
      }
      const db = requireDb();
      const rows = await db
        .select()
        .from(dbConnections)
        .where(
          and(
            eq(dbConnections.userId, ctx.session.user.id),
            cursor
              ? or(
                  gt(dbConnections.name, cursor.name),
                  and(eq(dbConnections.name, cursor.name), gt(dbConnections.id, cursor.id)),
                )
              : undefined,
          ),
        )
        .orderBy(asc(dbConnections.name), asc(dbConnections.id))
        .limit(limit + 1);
      const page = dbConnectionsKeysetPage(rows, limit);
      return {
        connections: page.connections.map(publicConnection),
        nextCursor: page.nextCursor,
      };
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
    return { connection: publicConnection(row!) };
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
      return { connection: publicConnection(row!) };
    }),

  delete: hostProcedure
    .input(z.object({ id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await ownedConnection(ctx.session.user.id, input.id);
      await db
        .delete(dbConnections)
        .where(and(eq(dbConnections.id, input.id), eq(dbConnections.userId, ctx.session.user.id)));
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
        const driver = await resolveDatabaseDriver(ctx.session.user.id, input.id);
        await driver.test();
      } else {
        const routed = await routeConnectionConfig(ctx.session.user.id, {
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
          await driver.close().catch((error: unknown) => {
            ignoreCaughtError(
              'test in connection procedures',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
          });
        }
      }
      return { ok: true as const, durationMs: Math.round(performance.now() - started) };
    }),
});
