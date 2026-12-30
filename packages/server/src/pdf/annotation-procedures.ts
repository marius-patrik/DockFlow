import { nodes } from '@dockflow/client/db/nodes-schema';
import { pdfAnnotations } from '@dockflow/client/db/pdf-schema';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, gt, or } from 'drizzle-orm';
import { z } from 'zod';
import { decodePdfAnnotationCursor } from '../decode-pdf-annotation-cursor';
import {
  allocateNodeSiblingName,
  liveSiblingNamesLower,
  lockNodeSiblingScope,
} from '../node-sibling-name';
import { fileNodeId } from '../nodes-backfill';
import { pdfAnnotationsKeysetPage } from '../pdf-annotations-keyset-page';
import { ensurePersonalWorkspaceId } from '../personal-workspace';
import { protectedProcedure, requireDb, t } from '../procedure';
import { annotationToClient } from './annotation-to-client';
import { annotationInput } from './pdf-inputs';

export const annotationsRouter = t.router({
  list: protectedProcedure
    .input(
      z.object({
        fileKey: z.string().min(1).max(512),
        cursor: z.string().min(1).max(512).optional(),
        limit: z.number().int().min(1).max(500).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      // Keyset pagination on (page, created_at, id) asc
      // (database.md §22): reading order, no OFFSET, so a
      // concurrent annotation cannot shift a page. Malformed
      // cursors fail closed.
      const limit = input.limit ?? 200;
      let cursor: ReturnType<typeof decodePdfAnnotationCursor> | null = null;
      if (input.cursor) {
        try {
          cursor = decodePdfAnnotationCursor(input.cursor);
        } catch {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
        }
      }
      const db = requireDb();
      const rows = await db
        .select()
        .from(pdfAnnotations)
        .where(
          and(
            eq(pdfAnnotations.userId, ctx.session.user.id),
            eq(pdfAnnotations.fileKey, input.fileKey),
            cursor
              ? or(
                  gt(pdfAnnotations.page, cursor.page),
                  and(
                    eq(pdfAnnotations.page, cursor.page),
                    or(
                      gt(pdfAnnotations.createdAt, new Date(cursor.createdAt)),
                      and(
                        eq(pdfAnnotations.createdAt, new Date(cursor.createdAt)),
                        gt(pdfAnnotations.id, cursor.id),
                      ),
                    ),
                  ),
                )
              : undefined,
          ),
        )
        // id (insertion sequence) breaks createdAt ties from
        // same-transaction writes (database.md §13).
        .orderBy(asc(pdfAnnotations.page), asc(pdfAnnotations.createdAt), asc(pdfAnnotations.id))
        .limit(limit + 1);
      const page = pdfAnnotationsKeysetPage(rows, limit);
      return { items: page.items.map(annotationToClient), nextCursor: page.nextCursor };
    }),
  create: protectedProcedure.input(annotationInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const userId = ctx.session.user.id;
    const workspaceId = await ensurePersonalWorkspaceId(db, userId);
    // Row 13: annotations FK to the file's `pdf` node, registered
    // first in the same transaction; fileKey stays the locator.
    const nodeId = fileNodeId(userId, 'pdf', input.fileKey);
    const row = await db.transaction(async (tx) => {
      await lockNodeSiblingScope(tx, userId);
      const [existing] = await tx
        .select({ id: nodes.id })
        .from(nodes)
        .where(eq(nodes.id, nodeId))
        .limit(1);
      if (!existing) {
        const taken = await liveSiblingNamesLower(tx, { ownerId: userId, parentId: null });
        await tx.insert(nodes).values({
          id: nodeId,
          ownerId: userId,
          workspaceId,
          parentId: null,
          kind: 'pdf',
          name: allocateNodeSiblingName(
            taken,
            input.fileKey.replace(/^(path|url|untitled):/, '') || 'Untitled PDF',
          ),
          version: 1,
        });
      }
      const [inserted] = await tx
        .insert(pdfAnnotations)
        .values({ userId, workspaceId, nodeId, ...input })
        .returning();
      return inserted!;
    });
    return annotationToClient(row);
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
