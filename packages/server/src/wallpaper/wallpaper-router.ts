import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { blobs } from '../db/schema';
import { decodeBase64WithCap } from '../decode-base64-with-cap';
import { protectedProcedure, t } from '../procedure';
import { requireDb } from '../require-db';
import { resolveBlobStore } from '../s3-blob-store';
import { MAX_WALLPAPER_UPLOAD_BYTES, processWallpaperImage } from './process-wallpaper-image';

/**
 * Custom wallpaper upload (`appearance.wallpaperCustom`): the image is
 * processed server-side (validate, cap dimensions, strip metadata,
 * WebP) and stored content-addressed in the blob store with a
 * catalogue row; the account's settings record keeps only the
 * `/api/wallpaper/<sha256>` reference, so the 256 KB settings cap is
 * never spent on image bytes and the choice syncs per account (and
 * per profile) like every other setting.
 */
export const wallpaperRouter = t.router({
  upload: protectedProcedure
    .input(
      z.object({
        dataBase64: z.string().max(Math.ceil(MAX_WALLPAPER_UPLOAD_BYTES * 1.4)),
      }),
    )
    .mutation(async ({ input }) => {
      let raw: Buffer;
      try {
        raw = decodeBase64WithCap(input.dataBase64, MAX_WALLPAPER_UPLOAD_BYTES);
      } catch {
        throw new TRPCError({
          code: 'PAYLOAD_TOO_LARGE',
          message: `Wallpaper image exceeds ${MAX_WALLPAPER_UPLOAD_BYTES / 1024 / 1024} MB`,
        });
      }
      let processed: Awaited<ReturnType<typeof processWallpaperImage>>;
      try {
        processed = await processWallpaperImage(raw);
      } catch (error) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: error instanceof Error ? error.message : 'Wallpaper image could not be read',
        });
      }
      const stored = await resolveBlobStore().put(processed.bytes);
      const db = requireDb();
      await db
        .insert(blobs)
        .values({
          sha256: stored.sha256,
          sizeBytes: stored.sizeBytes,
          contentType: processed.contentType,
          storageKey: stored.storageKey,
        })
        .onConflictDoNothing();
      return {
        sha256: stored.sha256,
        url: `/api/wallpaper/${stored.sha256}`,
        width: processed.width,
        height: processed.height,
        sizeBytes: stored.sizeBytes,
      };
    }),
});
