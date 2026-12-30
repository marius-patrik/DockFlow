import { clipboardItems } from '@dockflow/client/db/clipboard-schema';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, ilike, inArray, or } from 'drizzle-orm';
import { z } from 'zod';
import { clipboardItemInput } from './clipboard-item-input';
import { protectedProcedure, requireDb, t } from './procedure';

/**
 * Clipboard history sync (per account). The client keeps the live history
 * in localStorage for instant access and mirrors it here so it follows
 * the account; the server is the merge point across devices.
 *
 * Caps keep a runaway paste from bloating the row: text/html 256 KB,
 * image data URLs ~1.5 MB. Pruning keeps the newest `limit` unpinned
 * items; pinned items are never pruned.
 */

const MAX_LIST_BYTES = 8 * 1024 * 1024;

function serialize(row: typeof clipboardItems.$inferSelect) {
  return {
    id: row.id,
    kind: row.kind as 'text' | 'html' | 'image' | 'files',
    text: row.text,
    html: row.html,
    imageDataUrl: row.imageDataUrl,
    preview: row.preview,
    source: row.source,
    pinned: row.pinned,
    hash: row.hash,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export const clipboardRouter = t.router({
  list: protectedProcedure
    .input(
      z
        .object({
          query: z.string().trim().max(200).optional(),
          limit: z.number().int().min(1).max(500).default(200),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const query = input?.query;
      const rows = await db
        .select()
        .from(clipboardItems)
        .where(
          and(
            eq(clipboardItems.userId, ctx.session.user.id),
            query
              ? or(
                  ilike(clipboardItems.preview, `%${query}%`),
                  ilike(clipboardItems.text, `%${query}%`),
                )
              : undefined,
          ),
        )
        .orderBy(
          desc(clipboardItems.pinned),
          desc(clipboardItems.updatedAt),
          desc(clipboardItems.id),
        )
        .limit(input?.limit ?? 200);
      // Bound the response by bytes, not just rows: 500 rows x ~2 MB
      // payloads would otherwise be a ~1 GB JSON response. Rows are
      // pinned-first/newest-first, so truncation drops the oldest
      // unpinned payloads; the client merge is additive, so a truncated
      // list never deletes local history.
      const bounded: typeof rows = [];
      let bytes = 0;
      for (const row of rows) {
        const size =
          (row.text?.length ?? 0) + (row.html?.length ?? 0) + (row.imageDataUrl?.length ?? 0);
        if (bounded.length > 0 && bytes + size > MAX_LIST_BYTES) break;
        bounded.push(row);
        bytes += size;
      }
      return bounded.map(serialize);
    }),

  /** Insert, or bump updatedAt when the same content is copied again. */
  add: protectedProcedure.input(clipboardItemInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const userId = ctx.session.user.id;
    const [existing] = await db
      .select()
      .from(clipboardItems)
      .where(and(eq(clipboardItems.userId, userId), eq(clipboardItems.hash, input.hash)))
      .limit(1);
    if (existing) {
      const [row] = await db
        .update(clipboardItems)
        .set({
          updatedAt: new Date(),
          pinned: existing.pinned || input.pinned,
          source: input.source ?? existing.source,
        })
        .where(eq(clipboardItems.id, existing.id))
        .returning();
      return serialize(row!);
    }
    const [row] = await db
      .insert(clipboardItems)
      .values({
        userId,
        kind: input.kind,
        text: input.text ?? null,
        html: input.html ?? null,
        imageDataUrl: input.imageDataUrl ?? null,
        preview: input.preview,
        source: input.source ?? null,
        pinned: input.pinned,
        hash: input.hash,
      })
      .returning();
    return serialize(row!);
  }),

  setPinned: protectedProcedure
    .input(z.object({ id: z.number().int(), pinned: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .update(clipboardItems)
        .set({ pinned: input.pinned })
        .where(and(eq(clipboardItems.id, input.id), eq(clipboardItems.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Clipboard item not found' });
      return serialize(row);
    }),

  remove: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(clipboardItems)
        .where(
          and(eq(clipboardItems.id, input.id), eq(clipboardItems.userId, ctx.session.user.id)),
        );
      return { ok: true };
    }),

  clear: protectedProcedure
    .input(z.object({ keepPinned: z.boolean().default(true) }).optional())
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(clipboardItems)
        .where(
          and(
            eq(clipboardItems.userId, ctx.session.user.id),
            input?.keepPinned === false ? undefined : eq(clipboardItems.pinned, false),
          ),
        );
      return { ok: true };
    }),

  /** Drop unpinned items beyond the newest `limit`. */
  prune: protectedProcedure
    .input(z.object({ limit: z.number().int().min(0).max(1000) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select({ id: clipboardItems.id })
        .from(clipboardItems)
        .where(
          and(eq(clipboardItems.userId, ctx.session.user.id), eq(clipboardItems.pinned, false)),
        )
        .orderBy(desc(clipboardItems.updatedAt), desc(clipboardItems.id));
      const excess = rows.slice(input.limit).map((row) => row.id);
      if (excess.length > 0) {
        await db.delete(clipboardItems).where(inArray(clipboardItems.id, excess));
      }
      return { pruned: excess.length };
    }),
});
