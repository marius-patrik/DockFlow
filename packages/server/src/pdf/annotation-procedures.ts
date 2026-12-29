import { pdfAnnotations } from '@dockflow/client/db/pdf-schema';
import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure, requireDb, t } from '../procedure';
import { annotationToClient } from './annotation-to-client';
import { annotationInput } from './pdf-inputs';

export const annotationsRouter = t.router({
  list: protectedProcedure
    .input(z.object({ fileKey: z.string().min(1).max(512) }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(pdfAnnotations)
        .where(
          and(
            eq(pdfAnnotations.userId, ctx.session.user.id),
            eq(pdfAnnotations.fileKey, input.fileKey),
          ),
        )
        // id (insertion sequence) breaks createdAt ties from
        // same-transaction writes (database.md §13).
        .orderBy(asc(pdfAnnotations.page), asc(pdfAnnotations.createdAt), asc(pdfAnnotations.id));
      return rows.map(annotationToClient);
    }),
  create: protectedProcedure.input(annotationInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const [row] = await db
      .insert(pdfAnnotations)
      .values({ userId: ctx.session.user.id, ...input })
      .returning();
    return annotationToClient(row!);
  }),
  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        color: z.string().min(1).max(32).optional(),
        text: z.string().max(10_000).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .update(pdfAnnotations)
        .set({
          ...(input.color !== undefined ? { color: input.color } : {}),
          ...(input.text !== undefined ? { text: input.text } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(pdfAnnotations.id, input.id), eq(pdfAnnotations.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Annotation not found' });
      return annotationToClient(row);
    }),
  delete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const deleted = await db
        .delete(pdfAnnotations)
        .where(and(eq(pdfAnnotations.id, input.id), eq(pdfAnnotations.userId, ctx.session.user.id)))
        .returning({ id: pdfAnnotations.id });
      if (deleted.length === 0) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Annotation not found' });
      }
      return { deleted: true };
    }),
});
