import { initTRPC, TRPCError } from '@trpc/server';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { checkDatabase, getDb } from '../db';
import { notes } from '../db/schema';

const t = initTRPC.create();

export const appRouter = t.router({
  health: t.procedure.query(async () => ({
    ok: true,
    database: await checkDatabase(),
    time: new Date().toISOString(),
  })),
  notes: t.router({
    list: t.procedure.query(async () => {
      const db = getDb();
      if (!db) return [];
      return db.select().from(notes).orderBy(desc(notes.createdAt)).limit(50);
    }),
    create: t.procedure
      .input(z.object({ body: z.string().trim().min(1).max(2000) }))
      .mutation(async ({ input }) => {
        const db = getDb();
        if (!db) {
          throw new TRPCError({
            code: 'SERVICE_UNAVAILABLE',
            message: 'DATABASE_URL is not configured',
          });
        }
        const [note] = await db.insert(notes).values({ body: input.body }).returning();
        return note;
      }),
    delete: t.procedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ input }) => {
        const db = getDb();
        if (!db) {
          throw new TRPCError({
            code: 'SERVICE_UNAVAILABLE',
            message: 'DATABASE_URL is not configured',
          });
        }
        await db.delete(notes).where(eq(notes.id, input.id));
        return { deleted: input.id };
      }),
  }),
});

export type AppRouter = typeof appRouter;
