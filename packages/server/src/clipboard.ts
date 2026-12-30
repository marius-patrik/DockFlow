import { blobs, clipboardItems } from '@dockflow/client/db/schema';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, ilike, inArray, lt, or } from 'drizzle-orm';
import { z } from 'zod';
import type { BlobStore } from './blob-store';
import { clipboardItemInput } from './clipboard-item-input';
import { clipboardKeysetPage } from './clipboard-keyset-page';
import { decodeClipboardCursor } from './decode-clipboard-cursor';
import { parseClipboardImageDataUrl } from './parse-clipboard-image-data-url';
import { protectedProcedure, requireDb, t } from './procedure';
import { resolveBlobStore } from './s3-blob-store';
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

const MAX_LIST_BYTES = 8 * 1024 * 1024;

let store: BlobStore | undefined;
function blobStore(): BlobStore {
  store ??= resolveBlobStore();
  return store;
}

type ClipboardRow = typeof clipboardItems.$inferSelect & {
  imageContentType?: string | null;
  imageSizeBytes?: number | null;
};

async function serialize(row: ClipboardRow) {
  let imageDataUrl = row.imageDataUrl;
  if (!imageDataUrl && row.imageBlobSha) {
    const bytes = await blobStore().get(row.imageBlobSha);
    imageDataUrl = `data:${row.imageContentType ?? 'image/png'};base64,${Buffer.from(bytes).toString('base64')}`;
  }
  return {
    id: row.id,
    kind: row.kind as 'text' | 'html' | 'image' | 'files',
    text: row.text,
    html: row.html,
    imageDataUrl,
    preview: row.preview,
    source: row.source,
    pinned: row.pinned,
    hash: row.hash,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

async function serializeWithBlob(db: ReturnType<typeof requireDb>, row: ClipboardRow) {
  if (!row.imageBlobSha || row.imageContentType !== undefined) return serialize(row);
  const [blob] = await db
    .select({ contentType: blobs.contentType, sizeBytes: blobs.sizeBytes })
    .from(blobs)
    .where(eq(blobs.sha256, row.imageBlobSha))
    .limit(1);
  return serialize({
    ...row,
    imageContentType: blob?.contentType ?? null,
    imageSizeBytes: blob?.sizeBytes ?? null,
  });
}

export const clipboardRouter = t.router({
  /**
   * One keyset page of history (database.md §22), pinned-first
   * then newest-first on `(pinned, updated_at, id)`; pass the
   * returned `nextCursor` back as `cursor` for the next page.
   * The search query narrows in SQL before paging, so a cursor
   * always resumes inside the same filtered ordering.
   */
  list: protectedProcedure
    .input(
      z
        .object({
          query: z.string().trim().max(200).optional(),
          limit: z.number().int().min(1).max(500).default(200),
          cursor: z.string().max(512).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const query = input?.query;
      const limit = input?.limit ?? 200;
      const cursor = input?.cursor ? decodeClipboardCursor(input.cursor) : null;
      const cursorUpdatedAt = cursor ? new Date(cursor.updatedAt) : null;
      const rows = await db
        .select({
          item: clipboardItems,
          imageContentType: blobs.contentType,
          imageSizeBytes: blobs.sizeBytes,
        })
        .from(clipboardItems)
        .leftJoin(blobs, eq(blobs.sha256, clipboardItems.imageBlobSha))
        .where(
          and(
            eq(clipboardItems.userId, ctx.session.user.id),
            query
              ? or(
                  ilike(clipboardItems.preview, `%${query}%`),
                  ilike(clipboardItems.text, `%${query}%`),
                )
              : undefined,
            // Strictly after the cursor tuple in pinned/updatedAt/id
            // descending order (false < true, so an unpinned cursor
            // never re-enters the pinned partition).
            cursor && cursorUpdatedAt
              ? or(
                  lt(clipboardItems.pinned, cursor.pinned),
                  and(
                    eq(clipboardItems.pinned, cursor.pinned),
                    lt(clipboardItems.updatedAt, cursorUpdatedAt),
                  ),
                  and(
                    eq(clipboardItems.pinned, cursor.pinned),
                    eq(clipboardItems.updatedAt, cursorUpdatedAt),
                    lt(clipboardItems.id, cursor.id),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(
          desc(clipboardItems.pinned),
          desc(clipboardItems.updatedAt),
          desc(clipboardItems.id),
        )
        .limit(limit + 1);
      // Bound the response by bytes, not just rows: 500 rows x ~2 MB
      // payloads would otherwise be a ~1 GB JSON response. The page
      // helper applies both bounds and mints nextCursor from the
      // last returned row, so byte truncation resumes exactly
      // where it stopped instead of dropping the tail.
      const page = clipboardKeysetPage(
        rows.map(({ item, imageContentType, imageSizeBytes }) => ({
          ...item,
          imageContentType,
          imageSizeBytes,
        })),
        limit,
        (row) => {
          // Blob images travel as base64 data URLs on the wire.
          const imageBytes =
            row.imageDataUrl?.length ??
            (row.imageSizeBytes ? Math.ceil((row.imageSizeBytes * 4) / 3) + 32 : 0);
          return (row.text?.length ?? 0) + (row.html?.length ?? 0) + imageBytes;
        },
        MAX_LIST_BYTES,
      );
      return { items: await Promise.all(page.items.map(serialize)), nextCursor: page.nextCursor };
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
      return serializeWithBlob(db, row!);
    }
    const parsed = input.imageDataUrl ? parseClipboardImageDataUrl(input.imageDataUrl) : null;
    const imageBlobSha = parsed ? await storeClipboardImage(db, blobStore(), parsed) : null;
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
    return serialize({ ...row!, imageContentType: parsed?.contentType ?? null });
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
