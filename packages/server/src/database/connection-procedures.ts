import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { and, asc, eq, gt, or } from 'drizzle-orm';
import { z } from 'zod';
import { dbConnections } from '../db/schema';
import { dbConnectionKeysetPage } from '../db-connection-keyset-page';
import { createDriver, encryptPassword, evictDriver } from '../db-drivers';
import { decodeDbConnectionCursor } from '../decode-db-connection-cursor';
import { KEYSET_PAGE_DEFAULT, keysetListInput } from '../keyset-list-input';
import { hostProcedure, protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { connectionDraft } from './database-inputs';
import { ownedConnection } from './owned-connection';
import { publicConnection } from './public-connection';
import { resolveDatabaseDriver } from './resolve-database-driver';
import { routeConnectionConfig } from './route-connection-config';

export const databaseConnectionProcedures = t.router({
  /**
   * Keyset-paged in `(name, id)` asc (database.md §22): the name
   * order this list already used, id breaking equal-name ties.
   * The owner filter and tuple resume predicate are in the SQL
   * WHERE before the `limit + 1` probe, so pages stay full.
   */
  list: protectedProcedure.input(keysetListInput).query(async ({ ctx, input }) => {
    const cursor = decodeDbConnectionCursor(input?.cursor);
    const limit = input?.limit ?? KEYSET_PAGE_DEFAULT;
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
    const page = dbConnectionKeysetPage(rows, limit);
    return { items: page.items.map(publicConnection), nextCursor: page.nextCursor };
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
