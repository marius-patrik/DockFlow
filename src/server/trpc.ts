import { initTRPC, TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { checkDatabase, getDb } from '../db';
import { notes } from '../db/schema';
import type { Session } from './auth';

export interface Context {
  session: Session | null;
}

const t = initTRPC.context<Context>().create();

const protectedProcedure = t.procedure.use(({ ctx, next }) => {
  if (!ctx.session) {
    throw new TRPCError({ code: 'UNAUTHORIZED', message: 'Sign in required' });
  }
  return next({ ctx: { session: ctx.session } });
});

function requireDb() {
  const db = getDb();
  if (!db) {
    throw new TRPCError({
      code: 'SERVICE_UNAVAILABLE',
      message: 'DATABASE_URL is not configured',
    });
  }
  return db;
}

export const appRouter = t.router({
  health: t.procedure.query(async () => ({
    ok: true,
    database: await checkDatabase(),
    time: new Date().toISOString(),
  })),
  me: t.procedure.query(({ ctx }) => ctx.session?.user ?? null),
  notes: t.router({
    list: protectedProcedure.query(async ({ ctx }) => {
      const db = requireDb();
      return db
        .select()
        .from(notes)
        .where(eq(notes.userId, ctx.session.user.id))
        .orderBy(desc(notes.createdAt))
        .limit(50);
    }),
    create: protectedProcedure
      .input(z.object({ body: z.string().trim().min(1).max(2000) }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        const [note] = await db
          .insert(notes)
          .values({ body: input.body, userId: ctx.session.user.id })
          .returning();
        return note;
      }),
    delete: protectedProcedure
      .input(z.object({ id: z.number().int().positive() }))
      .mutation(async ({ ctx, input }) => {
        const db = requireDb();
        await db
          .delete(notes)
          .where(and(eq(notes.id, input.id), eq(notes.userId, ctx.session.user.id)));
        return { deleted: input.id };
      }),
  }),
});

export type AppRouter = typeof appRouter;
