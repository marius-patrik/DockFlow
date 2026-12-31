/**
 * Music slice 25: performance & scale server procedures
 * (.agents/requirements/music-performance.md). Server-paged library search with
 * a bounded TTL cache, sharp artwork thumbnails in a bounded disk
 * cache, and chunked resumable host-folder scans. Every procedure
 * auto-projects as an MCP tool.
 */
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, stat, utimes } from 'node:fs/promises';
import path from 'node:path';
import {
  ARTWORK_THUMBNAIL_SIZES,
  BoundedCache,
  MUSIC_PERFORMANCE_BUDGETS,
} from '@dockflow/client/lib/music-performance';
import { scanProgress } from '@dockflow/client/lib/music-performance-scan-progress';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, asc, count, desc, eq, gt, ilike, lt, or } from 'drizzle-orm';
import sharp from 'sharp';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { musicTracks } from './db/schema';
import { decodeMusicLibraryCursor } from './decode-music-library-cursor';
import { fetchUpstream } from './fetch-upstream';
import { findAudioFiles } from './music/find-audio-files';
import { importAudioFile } from './music/import-audio-file';
import { STAGING_DIR } from './music/music-store-constants';
import { musicLibraryKeysetPage } from './music-library-keyset-page';
import { hostProcedure, protectedProcedure } from './procedure';
import { requireDb } from './require-db';
import { resolveWorkspacePath } from './resolve-workspace-path';

const ARTWORK_CACHE_DIR = path.join(process.cwd(), 'data', 'music', 'artwork-cache');

interface CachedPage {
  at: number;
  payload: {
    tracks: (typeof musicTracks.$inferSelect)[];
    total: number;
    limit: number;
    nextCursor: string | null;
  };
}

const pageCache = new BoundedCache<string, CachedPage>(
  MUSIC_PERFORMANCE_BUDGETS.searchCacheMaxEntries,
  MUSIC_PERFORMANCE_BUDGETS.searchCacheMaxBytes,
  (entry) => JSON.stringify(entry.payload).length,
);

async function artworkCacheEntries(): Promise<
  Array<{ file: string; bytes: number; mtimeMs: number }>
> {
  const names = await readdir(ARTWORK_CACHE_DIR).catch((error: unknown) => {
    ignoreCaughtError(
      'artwork cache entries in music performance',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [] as string[];
  });
  const entries = [];
  for (const name of names) {
    if (!name.endsWith('.webp')) continue;
    const file = path.join(ARTWORK_CACHE_DIR, name);
    const info = await stat(file).catch((error: unknown) => {
      ignoreCaughtError(
        'names in music performance',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    });
    if (info) entries.push({ file, bytes: info.size, mtimeMs: info.mtimeMs });
  }
  return entries;
}

/** Prune oldest-first until the disk cache fits its byte budget. */
async function pruneArtworkCache(): Promise<void> {
  const entries = (await artworkCacheEntries()).sort((a, b) => a.mtimeMs - b.mtimeMs);
  let total = entries.reduce((sum, entry) => sum + entry.bytes, 0);
  for (const entry of entries) {
    if (total <= MUSIC_PERFORMANCE_BUDGETS.artworkCacheMaxBytes) break;
    await rm(entry.file, { force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'entries in music performance',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    total -= entry.bytes;
  }
}

const sortKeyColumns = {
  title: musicTracks.title,
  artist: musicTracks.artist,
  album: musicTracks.album,
} as const;

const sortColumns = {
  title: asc(musicTracks.title),
  artist: asc(musicTracks.artist),
  album: asc(musicTracks.album),
  dateAdded: desc(musicTracks.createdAt),
} as const;

export const musicPerformanceProcedures = {
  performanceCatalogue: protectedProcedure.query(() => ({
    budgets: MUSIC_PERFORMANCE_BUDGETS,
    artworkThumbnailSizes: ARTWORK_THUMBNAIL_SIZES,
    searchCache: pageCache.stats(),
  })),

  /**
   * Server-paged library browse/search: a 100k-track library never
   * ships whole to the client. Pages are keyset (database.md §22):
   * pass the returned `nextCursor` back as `cursor` to resume
   * strictly after the last row of the page under the same sort,
   * so concurrent inserts cannot shift a page. Repeat queries
   * inside the TTL are served from the bounded in-memory cache.
   */
  libraryPage: protectedProcedure
    .input(
      z.object({
        query: z.string().max(200).default(''),
        cursor: z.string().max(1024).optional(),
        limit: z.number().int().min(1).max(MUSIC_PERFORMANCE_BUDGETS.libraryPageMax).default(100),
        sort: z.enum(['title', 'artist', 'album', 'dateAdded']).default('title'),
        favouritesOnly: z.boolean().default(false),
      }),
    )
    .query(async ({ ctx, input }) => {
      const started = performance.now();
      const cursor = input.cursor ? decodeMusicLibraryCursor(input.cursor) : null;
      if (cursor && cursor.sort !== input.sort) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid pagination cursor' });
      }
      const cacheKey = [
        ctx.session.user.id,
        input.query.trim().toLowerCase(),
        input.cursor ?? '',
        input.limit,
        input.sort,
        input.favouritesOnly,
      ].join('|');
      const cached = pageCache.get(cacheKey);
      if (cached && Date.now() - cached.at < MUSIC_PERFORMANCE_BUDGETS.searchCacheTtlMs) {
        return {
          ...cached.payload,
          cached: true,
          elapsedMs: Math.round((performance.now() - started) * 10) / 10,
        };
      }
      const db = requireDb();
      const term = input.query.trim();
      const conditions = [eq(musicTracks.userId, ctx.session.user.id)];
      if (input.favouritesOnly) conditions.push(eq(musicTracks.favourite, true));
      if (term) {
        const pattern = `%${term.replace(/[%_\\]/g, '\\$&')}%`;
        const match = or(
          ilike(musicTracks.title, pattern),
          ilike(musicTracks.artist, pattern),
          ilike(musicTracks.album, pattern),
          ilike(musicTracks.genre, pattern),
          ilike(musicTracks.composer, pattern),
        );
        if (match) conditions.push(match);
      }
      const totalWhere = and(...conditions);
      if (cursor) {
        // Strictly after the cursor tuple in the page ordering:
        // text sorts ascend on (key, id); dateAdded descends on
        // created_at with id ascending as the tie-break.
        const after =
          cursor.sort === 'dateAdded'
            ? or(
                lt(musicTracks.createdAt, new Date(cursor.key)),
                and(eq(musicTracks.createdAt, new Date(cursor.key)), gt(musicTracks.id, cursor.id)),
              )
            : or(
                gt(sortKeyColumns[cursor.sort], cursor.key),
                and(eq(sortKeyColumns[cursor.sort], cursor.key), gt(musicTracks.id, cursor.id)),
              );
        if (after) conditions.push(after);
      }
      const where = and(...conditions);
      const [totalRow] = await db.select({ value: count() }).from(musicTracks).where(totalWhere);
      const total = totalRow?.value ?? 0;
      const rows = await db
        .select()
        .from(musicTracks)
        .where(where)
        .orderBy(sortColumns[input.sort], asc(musicTracks.id))
        .limit(input.limit + 1);
      const { tracks, nextCursor } = musicLibraryKeysetPage(rows, input.limit, input.sort);
      const payload = { tracks, total, limit: input.limit, nextCursor };
      pageCache.set(cacheKey, { at: Date.now(), payload });
      return {
        ...payload,
        cached: false,
        elapsedMs: Math.round((performance.now() - started) * 10) / 10,
      };
    }),

  /**
   * Artwork at the size the surface renders, generated server-side
   * with sharp and disk-cached (bounded, LRU-pruned). Tracks without
   * remote artwork return `dataUrl: null` plainly.
   */
  artworkThumbnail: protectedProcedure
    .input(
      z.object({
        trackId: z.number().int(),
        size: z.union([z.literal(64), z.literal(128), z.literal(256), z.literal(512)]).default(128),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [track] = await db
        .select({ artworkUrl: musicTracks.artworkUrl })
        .from(musicTracks)
        .where(and(eq(musicTracks.id, input.trackId), eq(musicTracks.userId, ctx.session.user.id)));
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      if (!track.artworkUrl || !/^https?:\/\//i.test(track.artworkUrl)) {
        return { dataUrl: null, cached: false, bytes: 0, size: input.size };
      }
      const hash = createHash('sha256').update(track.artworkUrl).digest('hex');
      const file = path.join(ARTWORK_CACHE_DIR, `${hash}-${input.size}.webp`);
      const hit = await stat(file).catch((error: unknown) => {
        ignoreCaughtError(
          'artwork thumbnail in music performance',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (hit) {
        await utimes(file, new Date(), new Date()).catch((error: unknown) => {
          ignoreCaughtError(
            'artwork thumbnail in music performance',
            error,
            'absent or unreadable path is the expected probe outcome',
          );
        });
        const bytes = await Bun.file(file).arrayBuffer();
        return {
          dataUrl: `data:image/webp;base64,${Buffer.from(bytes).toString('base64')}`,
          cached: true,
          bytes: hit.size,
          size: input.size,
        };
      }
      const upstream = await fetchUpstream(track.artworkUrl, { maxBytes: 8 * 1024 * 1024 });
      if (upstream.status < 200 || upstream.status >= 300) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: `Artwork fetch failed (${upstream.status})`,
        });
      }
      const thumbnail = await sharp(Buffer.from(upstream.body))
        .resize(input.size, input.size, { fit: 'cover' })
        .webp({ quality: 82 })
        .toBuffer();
      await mkdir(ARTWORK_CACHE_DIR, { recursive: true });
      await Bun.write(file, thumbnail);
      await pruneArtworkCache();
      return {
        dataUrl: `data:image/webp;base64,${thumbnail.toString('base64')}`,
        cached: false,
        bytes: thumbnail.length,
        size: input.size,
      };
    }),

  artworkCacheStats: protectedProcedure.query(async () => {
    const entries = await artworkCacheEntries();
    return {
      entries: entries.length,
      bytes: entries.reduce((sum, entry) => sum + entry.bytes, 0),
      maxBytes: MUSIC_PERFORMANCE_BUDGETS.artworkCacheMaxBytes,
      searchCache: pageCache.stats(),
    };
  }),

  /** Shared-by-URL cache: clearing is host-gated like other shared state. */
  clearArtworkCache: hostProcedure.mutation(async () => {
    const entries = await artworkCacheEntries();
    await rm(ARTWORK_CACHE_DIR, { recursive: true, force: true });
    pageCache.clear();
    return { cleared: entries.length };
  }),

  /**
   * Chunked, resumable workspace-folder scan: each call imports one
   * chunk through the same probe/content-addressed pipeline as
   * `importFromHost`. The client drives chunks — cancel is stopping,
   * resume is continuing from `nextOffset` (checkpoint in the panel).
   */
  scanHostFolder: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        offset: z.number().int().min(0).max(1_000_000).default(0),
        limit: z.number().int().min(1).max(MUSIC_PERFORMANCE_BUDGETS.scanChunkMax).default(100),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { abs } = resolveWorkspacePath(input.path);
      await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
      const info = await stat(abs).catch((error: unknown) => {
        ignoreCaughtError(
          'scan host folder in music performance',
          error,
          'best-effort teardown; the primary outcome is already decided',
        );
        return null;
      });
      if (!info?.isDirectory()) {
        throw new TRPCError({ code: 'NOT_FOUND', message: `Folder not found: ${input.path}` });
      }
      const files = (await findAudioFiles(abs)).sort((a, b) => a.localeCompare(b));
      const chunk = files.slice(input.offset, input.offset + input.limit);
      const trackIds: number[] = [];
      const errors: Array<{ file: string; message: string }> = [];
      for (const file of chunk) {
        const staging = path.join(STAGING_DIR, randomUUID());
        await mkdir(staging, { recursive: true });
        try {
          const copy = path.join(staging, path.basename(file));
          await Bun.write(copy, Bun.file(file));
          trackIds.push(
            await importAudioFile(ctx.session.user.id, copy, {
              title: path.basename(file, path.extname(file)),
              source: 'scan',
            }),
          );
        } catch (error) {
          errors.push({
            file: path.relative(abs, file),
            message: error instanceof Error ? error.message : String(error),
          });
        } finally {
          await rm(staging, { recursive: true, force: true }).catch((error: unknown) => {
            ignoreCaughtError(
              'scan host folder in music performance',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
          });
        }
      }
      const nextOffset =
        input.offset + chunk.length < files.length ? input.offset + chunk.length : null;
      const progress = scanProgress(input.offset + chunk.length, files.length, 0, 0);
      return {
        total: files.length,
        offset: input.offset,
        processed: chunk.length,
        imported: trackIds.length,
        trackIds,
        errors,
        nextOffset,
        done: nextOffset === null,
        percent: progress.percent,
      };
    }),
};
