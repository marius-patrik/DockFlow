import { TRPCError } from '@trpc/server';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { clipboardBlobStore } from './clipboard-blob-store';
import { clipboardItemInput } from './clipboard-item-input';
import { blobs, clipboardItems } from './db/schema';
import { CLIPBOARD_PAGE_MAX, listClipboardItems } from './list-clipboard-items';
import { parseClipboardImageDataUrl } from './parse-clipboard-image-data-url';
import { protectedProcedure, t } from './procedure';
import { requireDb } from './require-db';
import { type ClipboardRow, serializeClipboardItem } from './serialize-clipboard-item';
import { storeClipboardImage } from './store-clipboard-image';

/**
 * Clipboard history sync (per account). The client keeps the live history
 * in localStorage for instant access and mirrors it here so it follows
 * the account; the server is the merge point across devices.
 *
 * Caps keep a runaway paste from bloating the row: text/html 256 KB,
 * image data URLs ~1.5 MB. Image bytes are stored in the blob store
 * (database.md §9) and rebuilt into a data URL on read, so the API
 * shape is unchanged while Postgres carries only the sha reference;
 * a data URL that does not parse canonically keeps the legacy
 * column rather than losing the copy. Pruning keeps the newest
 * `limit` unpinned items; pinned items are never pruned.
 */

async function serializeWithBlob(db: ReturnType<typeof requireDb>, row: ClipboardRow) {
  if (!row.imageBlobSha || row.imageContentType !== undefined) return serializeClipboardItem(row);
  const [blob] = await db
    .select({ contentType: blobs.contentType, sizeBytes: blobs.sizeBytes })
    .from(blobs)
    .where(eq(blobs.sha256, row.imageBlobSha))
    .limit(1);
  return serializeClipboardItem({
    ...row,
    imageContentType: blob?.contentType ?? null,
    imageSizeBytes: blob?.sizeBytes ?? null,
  });
}

export const clipboardRouter = t.router({
  // Keyset pagination on (pinned, updated_at, id) desc (§22):
  // returns { items, nextCursor } like browser.bookmarks.list,
  // byte-bounded per page. Auto-projects as MCP tool
  // clipboard.list with the same shape (gated class).
  list: protectedProcedure
    .input(
      z
        .object({
          query: z.string().trim().max(200).optional(),
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(CLIPBOARD_PAGE_MAX).optional(),
        })
        .optional(),
    )
    .query(({ ctx, input }) => listClipboardItems(requireDb(), ctx.session.user.id, input ?? {})),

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
      return serializeWithBlob(db, row!);
    }
    const parsed = input.imageDataUrl ? parseClipboardImageDataUrl(input.imageDataUrl) : null;
    const imageBlobSha = parsed
      ? await storeClipboardImage(db, clipboardBlobStore(), parsed)
      : null;
    const [row] = await db
      .insert(clipboardItems)
      .values({
        userId,
        kind: input.kind,
        text: input.text ?? null,
        html: input.html ?? null,
        imageDataUrl: imageBlobSha ? null : (input.imageDataUrl ?? null),
        imageBlobSha,
        preview: input.preview,
        source: input.source ?? null,
        pinned: input.pinned,
        hash: input.hash,
      })
      .returning();
    return serializeClipboardItem({ ...row!, imageContentType: parsed?.contentType ?? null });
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
      return serializeWithBlob(db, row);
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
