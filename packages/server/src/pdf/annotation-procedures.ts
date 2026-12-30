import { TRPCError } from '@trpc/server';
import { and, asc, eq, gt, or } from 'drizzle-orm';
import { z } from 'zod';
import { nodes } from '../db/nodes-schema';
import { pdfAnnotations } from '../db/pdf-schema';
import { decodePdfAnnotationCursor } from '../decode-pdf-annotation-cursor';
import { fileNodeId } from '../file-node-id';
import { KEYSET_PAGE_DEFAULT, KEYSET_PAGE_MAX } from '../keyset-list-input';
import {
  allocateNodeSiblingName,
  liveSiblingNamesLower,
  lockNodeSiblingScope,
} from '../node-sibling-name';
import { pdfAnnotationKeysetPage } from '../pdf-annotation-keyset-page';
import { ensurePersonalWorkspaceId } from '../personal-workspace';
import { protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { annotationToClient } from './annotation-to-client';
import { annotationInput } from './pdf-inputs';
import { nodes } from '../db/nodes-schema';
import { pdfAnnotations } from '../db/pdf-schema';
import { decodePdfAnnotationCursor } from '../decode-pdf-annotation-cursor';
import { KEYSET_PAGE_DEFAULT, KEYSET_PAGE_MAX } from '../keyset-list-input';
import { allocateNodeSiblingName, liveSiblingNamesLower, lockNodeSiblingScope } from '../node-sibling-name';
import { pdfAnnotationKeysetPage } from '../pdf-annotation-keyset-page';
import { ensurePersonalWorkspaceId } from '../personal-workspace';
import { fileNodeId } from '../legacy-node-id';

export const annotationsRouter = t.router({
  /**
   * Keyset-paged in `(page, created_at, id)` asc
   * (database.md §22) — the order this list already used, id
   * (insertion sequence) breaking createdAt ties from
   * same-transaction writes (§13). Owner + file filters and
   * the tuple resume are in the SQL WHERE before the
   * `limit + 1` probe.
   */
  list: protectedProcedure
    .input(
      z.object({
        fileKey: z.string().min(1).max(512),
        cursor: z.string().min(1).max(512).optional(),
        limit: z.number().int().min(1).max(KEYSET_PAGE_MAX).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const cursor = decodePdfAnnotationCursor(input.cursor);
      const limit = input.limit ?? KEYSET_PAGE_DEFAULT;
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
                    gt(pdfAnnotations.createdAt, new Date(cursor.createdAt)),
                  ),
                  and(
                    eq(pdfAnnotations.page, cursor.page),
                    eq(pdfAnnotations.createdAt, new Date(cursor.createdAt)),
                    gt(pdfAnnotations.id, cursor.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(asc(pdfAnnotations.page), asc(pdfAnnotations.createdAt), asc(pdfAnnotations.id))
        .limit(limit + 1);
      const page = pdfAnnotationKeysetPage(rows, limit);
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
