import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readdir, readFile, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { videoBookmarks, videoLibraryItems, videoPlaylists } from '@dockflow/client/db/schema';
import {
  browseLibrary,
  describeStream,
  findDuplicates,
  formatBitrate,
  formatBytes,
  formatDuration,
  groupCollections,
  groupShows,
  type LibraryViewItem,
  libraryFacets,
  normalizeTagPatch,
  normalizeTags,
  parseLibraryImport,
  playbackStatistics,
  rankPosterCandidates,
  serializeLibraryExport,
  verifyChecksum,
} from '@dockflow/client/lib/video-metadata';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { hostProcedure, protectedProcedure, requireDb } from './procedure';
import { scanVideoLibraryFolder } from './video-library';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from './workspace-path';

/** Video slice 14 (parity §12 remainder + §13): library views
 * (movies/shows/music-videos/other, season grouping, collections,
 * duplicates), browse filter/sort + facets, poster art (embedded /
 * folder), cached thumbnails, media-information dialog data, tag
 * write-back, cover/attachment extraction, SHA-256 checksum, library
 * export/import/rebuild, playback statistics. Auto-MCP via video.*.
 * File reads/writes are host-gated and workspace-path-guarded. */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const THUMB_DIR = path.join(process.cwd(), 'data', 'video-cache', 'thumbs');
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const MAX_ATTACHMENT_BYTES = 16 * 1024 * 1024;

async function run(
  command: string[],
  timeoutMs: number,
): Promise<{ code: number; stdout: string; stderr: string }> {
  const proc = Bun.spawn(command, { stdout: 'pipe', stderr: 'pipe' });
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  const [stdout, stderr, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  clearTimeout(timer);
  return { code, stdout, stderr };
}

type LibraryRow = typeof videoLibraryItems.$inferSelect;

function toViewItem(row: LibraryRow): LibraryViewItem {
  return {
    id: row.id,
    path: row.path,
    title: row.title,
    kind: row.kind,
    year: row.year,
    season: row.season,
    episode: row.episode,
    durationSec: row.durationSec,
    sizeBytes: row.sizeBytes,
    width: row.width,
    height: row.height,
    rating: row.rating,
    watched: row.watched,
    favourite: row.favourite,
    missing: row.missing,
    tags: (row.tags ?? {}) as Record<string, string>,
  };
}

async function ownedItems(userId: string): Promise<LibraryRow[]> {
  const db = requireDb();
  return db.select().from(videoLibraryItems).where(eq(videoLibraryItems.userId, userId));
}

async function guardedFile(relPath: string): Promise<string> {
  const { abs } = resolveWorkspacePath(relPath);
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  const info = await stat(abs).catch((error: unknown) => {
    ignoreCaughtError(
      'guarded file in video metadata',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  if (!info?.isFile())
    throw new TRPCError({ code: 'NOT_FOUND', message: `No such file: ${relPath}` });
  return abs;
}

export async function sha256File(absPath: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(absPath)) hash.update(chunk as Buffer);
  return hash.digest('hex');
}

/** Generate (or reuse) a cached JPEG thumbnail at 10% into the file. */
export async function thumbnailFor(
  absPath: string,
  durationSec: number | null,
): Promise<{ cachePath: string; cached: boolean }> {
  await mkdir(THUMB_DIR, { recursive: true });
  const info = await stat(absPath);
  const key = createHash('sha256')
    .update(`${absPath}:${info.size}:${Math.round(info.mtimeMs)}`)
    .digest('hex')
    .slice(0, 32);
  const cachePath = path.join(THUMB_DIR, `${key}.jpg`);
  const existing = await stat(cachePath).catch((error: unknown) => {
    ignoreCaughtError(
      'thumbnail for in video metadata',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  if (existing && existing.size > 0) return { cachePath, cached: true };
  const atSec = durationSec && durationSec > 2 ? Math.min(durationSec * 0.1, durationSec - 1) : 0;
  const result = await run(
    [
      FFMPEG,
      '-v',
      'error',
      '-y',
      '-ss',
      String(atSec),
      '-i',
      absPath,
      '-frames:v',
      '1',
      '-vf',
      'scale=320:-2',
      '-q:v',
      '4',
      cachePath,
    ],
    60_000,
  );
  if (result.code !== 0)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Thumbnail failed: ${result.stderr.slice(0, 300)}`,
    });
  return { cachePath, cached: false };
}

async function probeMedia(absPath: string) {
  const { probeFile } = await import('./video');
  return probeFile(absPath);
}

const pathInput = z.object({ path: z.string().min(1).max(1024) });

export const videoMetadataProcedures = {
  libraryViews: protectedProcedure.query(async ({ ctx }) => {
    const items = (await ownedItems(ctx.session.user.id)).map(toViewItem);
    return {
      facets: libraryFacets(items),
      shows: groupShows(items),
      collections: groupCollections(items),
      duplicates: findDuplicates(items),
    };
  }),
  libraryBrowse: protectedProcedure
    .input(
      z
        .object({
          view: z.enum(['all', 'movies', 'shows', 'music-videos', 'other']).default('all'),
          genre: z.string().max(128).optional(),
          yearFrom: z.number().int().min(1800).max(2200).optional(),
          yearTo: z.number().int().min(1800).max(2200).optional(),
          minRating: z.number().int().min(0).max(5).optional(),
          watched: z.enum(['all', 'watched', 'unwatched']).default('all'),
          resolution: z.enum(['all', 'sd', 'hd', 'full-hd', 'uhd', 'unknown']).default('all'),
          search: z.string().max(256).optional(),
          sort: z.enum(['title', 'year', 'rating', 'duration', 'size', 'recent']).default('title'),
          limit: z.number().int().min(1).max(2000).default(500),
        })
        .prefault({}),
    )
    .query(async ({ ctx, input }) => {
      const rows = await ownedItems(ctx.session.user.id);
      const byId = new Map(rows.map((row) => [row.id, row]));
      const { sort, limit, ...filter } = input;
      const browsed = browseLibrary(
        rows.map(toViewItem),
        filter,
        sort === 'recent' ? 'title' : sort,
      );
      const ordered =
        sort === 'recent'
          ? browsed.sort(
              (a, b) =>
                (byId.get(b.id)?.lastPlayedAt?.getTime() ?? 0) -
                (byId.get(a.id)?.lastPlayedAt?.getTime() ?? 0),
            )
          : browsed;
      return { total: ordered.length, items: ordered.slice(0, limit) };
    }),
  posterArt: hostProcedure.input(pathInput).query(async ({ input }) => {
    const abs = await guardedFile(input.path);
    const probe = await probeMedia(abs);
    const embedded = probe.streams.filter((s) => s.attachedPic);
    const folder = path.dirname(abs);
    const files = await readdir(folder).catch((error: unknown) => {
      ignoreCaughtError(
        'embedded in video metadata',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return [] as string[];
    });
    const candidates = rankPosterCandidates(path.basename(abs), files);
    const best = candidates[0] ?? null;
    let folderArt: { fileName: string; dataUrl: string } | null = null;
    if (best) {
      const artAbs = path.join(folder, best);
      const info = await stat(artAbs).catch((error: unknown) => {
        ignoreCaughtError(
          'files in video metadata',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (info && info.size <= MAX_IMAGE_BYTES) {
        const ext = path.extname(best).toLowerCase();
        const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
        folderArt = {
          fileName: best,
          dataUrl: `data:${mime};base64,${(await readFile(artAbs)).toString('base64')}`,
        };
      }
    }
    return {
      embedded: embedded.map((s) => ({
        streamIndex: s.index,
        codec: s.codec,
        width: s.width,
        height: s.height,
      })),
      folderCandidates: candidates,
      folderArt,
      source: embedded.length > 0 ? 'embedded' : folderArt ? 'folder' : 'none',
    };
  }),
  thumbnail: hostProcedure.input(pathInput).query(async ({ input }) => {
    const abs = await guardedFile(input.path);
    const probe = await probeMedia(abs).catch((error: unknown) => {
      ignoreCaughtError(
        'thumbnail in video metadata',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    });
    const { cachePath, cached } = await thumbnailFor(abs, probe?.durationSec ?? null);
    const bytes = await readFile(cachePath);
    return {
      cached,
      dataUrl: `data:image/jpeg;base64,${bytes.toString('base64')}`,
    };
  }),
  mediaInfo: hostProcedure.input(pathInput).query(async ({ input }) => {
    const abs = await guardedFile(input.path);
    const [probe, info] = await Promise.all([probeMedia(abs), stat(abs)]);
    return {
      path: input.path,
      container: probe.container,
      extension: probe.extension,
      durationSec: probe.durationSec,
      durationLabel: formatDuration(probe.durationSec),
      sizeBytes: info.size,
      sizeLabel: formatBytes(info.size),
      bitrate: probe.bitrate,
      bitrateLabel: formatBitrate(probe.bitrate),
      streams: probe.streams.map((stream) => ({ ...stream, detail: describeStream(stream) })),
      tags: normalizeTags(probe.tags),
      chapters: probe.chapters,
      attachments: probe.streams
        .filter((s) => s.kind === 'attachment')
        .map((s) => ({
          streamIndex: s.index,
          codec: s.codec,
          filename: s.filename,
          mimetype: s.mimetype,
          attachedPic: s.attachedPic,
        })),
      // ffprobe does not expose Matroska editions/ordered chapters;
      // stated plainly instead of faked (parity §13/§14 partial).
      editions: [] as Array<{ title: string }>,
      editionsNote: 'Edition list is not exposed by ffprobe for this container.',
    };
  }),
  editTags: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        tags: z.record(z.string(), z.string().max(1024)),
      }),
    )
    .mutation(async ({ input }) => {
      const abs = await guardedFile(input.path);
      const patch = normalizeTagPatch(input.tags);
      if (patch.length === 0)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No editable tags supplied' });
      const ext = path.extname(abs);
      const temp = `${abs}.dockflow-tags${ext}`;
      const args = [FFMPEG, '-v', 'error', '-y', '-i', abs, '-map', '0', '-c', 'copy'];
      for (const { key, value } of patch) args.push('-metadata', `${key}=${value}`);
      args.push(temp);
      const result = await run(args, 300_000);
      if (result.code !== 0) {
        await rm(temp, { force: true });
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Tag write failed: ${result.stderr.slice(0, 300)}`,
        });
      }
      await rename(temp, abs);
      const probe = await probeMedia(abs);
      return { tags: normalizeTags(probe.tags) };
    }),
  extractAttachment: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024), streamIndex: z.number().int().min(0) }))
    .mutation(async ({ input }) => {
      const abs = await guardedFile(input.path);
      const probe = await probeMedia(abs);
      const stream = probe.streams.find((s) => s.index === input.streamIndex);
      if (!stream || stream.kind !== 'attachment')
        throw new TRPCError({ code: 'NOT_FOUND', message: 'No such attachment stream' });
      await mkdir(THUMB_DIR, { recursive: true });
      const outName = stream.filename ?? `attachment-${stream.index}.bin`;
      const temp = path.join(THUMB_DIR, `extract-${Date.now()}-${path.basename(outName)}`);
      const result = await run(
        [
          FFMPEG,
          '-v',
          'error',
          '-y',
          '-i',
          abs,
          '-map',
          `0:${stream.index}`,
          '-c',
          'copy',
          '-frames:v',
          '1',
          temp,
        ],
        120_000,
      );
      if (result.code !== 0) {
        await rm(temp, { force: true });
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Attachment extract failed: ${result.stderr.slice(0, 300)}`,
        });
      }
      const bytes = await readFile(temp);
      await rm(temp, { force: true });
      if (bytes.length > MAX_ATTACHMENT_BYTES)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Attachment exceeds 16 MB cap' });
      return {
        fileName: path.basename(outName),
        mimetype: stream.mimetype ?? 'application/octet-stream',
        sizeBytes: bytes.length,
        base64: bytes.toString('base64'),
      };
    }),
  checksum: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        expectedSha256: z.string().max(128).optional(),
      }),
    )
    .query(async ({ input }) => {
      const abs = await guardedFile(input.path);
      const actual = await sha256File(abs);
      return verifyChecksum(actual, input.expectedSha256);
    }),
  playbackStatistics: protectedProcedure
    .input(
      z.object({
        samples: z
          .array(
            z.object({
              atSec: z.number().min(0),
              bitrateBps: z.number().min(0).nullable(),
              bufferSec: z.number().min(0),
              decodedFrames: z.number().int().min(0),
              droppedFrames: z.number().int().min(0),
            }),
          )
          .max(10_000),
      }),
    )
    .query(({ input }) => playbackStatistics(input.samples)),
  libraryExport: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const userId = ctx.session.user.id;
    const [items, playlists, bookmarks] = await Promise.all([
      ownedItems(userId),
      db.select().from(videoPlaylists).where(eq(videoPlaylists.userId, userId)),
      db.select().from(videoBookmarks).where(eq(videoBookmarks.userId, userId)),
    ]);
    const pathById = new Map(items.map((item) => [item.id, item.path]));
    return serializeLibraryExport(
      items.map((item) => ({
        path: item.path,
        title: item.title,
        kind: item.kind,
        year: item.year,
        season: item.season,
        episode: item.episode,
        durationSec: item.durationSec,
        watched: item.watched,
        favourite: item.favourite,
        rating: item.rating,
        playCount: item.playCount,
        positionSec: item.positionSec,
      })),
      playlists.map((list) => ({
        name: list.name,
        paths: ((list.itemIds ?? []) as number[])
          .map((id) => pathById.get(id))
          .filter((p): p is string => Boolean(p)),
      })),
      bookmarks.map((mark) => ({
        path: mark.path,
        positionSec: mark.positionSec,
        name: mark.name,
      })),
    );
  }),
  libraryImport: hostProcedure
    .input(z.object({ payload: z.unknown() }))
    .mutation(async ({ ctx, input }) => {
      const parsed = parseLibraryImport(input.payload);
      const db = requireDb();
      const userId = ctx.session.user.id;
      const existing = await ownedItems(userId);
      const byPath = new Map(existing.map((row) => [row.path, row]));
      let added = 0;
      let updated = 0;
      for (const item of parsed.items) {
        const prior = byPath.get(item.path);
        if (prior) {
          await db
            .update(videoLibraryItems)
            .set({ ...item, updatedAt: new Date() })
            .where(eq(videoLibraryItems.id, prior.id));
          updated += 1;
        } else {
          const [created] = await db
            .insert(videoLibraryItems)
            .values({ userId, ...item })
            .returning();
          if (created) byPath.set(item.path, created);
          added += 1;
        }
      }
      let playlistsCreated = 0;
      for (const list of parsed.playlists) {
        const itemIds = list.paths
          .map((p) => byPath.get(p)?.id)
          .filter((id): id is number => id !== undefined);
        await db.insert(videoPlaylists).values({ userId, name: list.name, itemIds });
        playlistsCreated += 1;
      }
      let bookmarksCreated = 0;
      for (const mark of parsed.bookmarks) {
        const [dupe] = await db
          .select()
          .from(videoBookmarks)
          .where(
            and(
              eq(videoBookmarks.userId, userId),
              eq(videoBookmarks.path, mark.path),
              eq(videoBookmarks.positionSec, mark.positionSec),
            ),
          );
        if (dupe) continue;
        await db.insert(videoBookmarks).values({ userId, ...mark });
        bookmarksCreated += 1;
      }
      return { added, updated, playlistsCreated, bookmarksCreated };
    }),
  libraryRebuild: hostProcedure
    .input(z.object({ folder: z.string().max(1024).default('.') }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const removed = await db
        .delete(videoLibraryItems)
        .where(eq(videoLibraryItems.userId, ctx.session.user.id))
        .returning({ id: videoLibraryItems.id });
      const scanned = await scanVideoLibraryFolder(ctx.session.user.id, input.folder, true);
      return { removed: removed.length, ...scanned };
    }),
};
