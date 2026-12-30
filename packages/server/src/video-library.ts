import { readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  videoBookmarks,
  videoLibraryItems,
  videoPlaylistItems,
  videoPlaylists,
} from './db/schema';
import { matchesSmartRules } from '@dockflow/client/lib/matches-smart-rules';
import { parseM3u } from '@dockflow/client/lib/parse-m3u';
import { parseVideoFilename } from '@dockflow/client/lib/parse-video-filename';
import { serializeM3u } from '@dockflow/client/lib/serialize-m3u';
import { type SmartRules, VIDEO_EXTENSIONS } from '@dockflow/client/lib/video-library';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { hostProcedure, protectedProcedure } from './procedure';
import { requireDb } from './require-db';
import { resolveWorkspacePath } from './resolve-workspace-path';
import { syncVideoPlaylistItems } from './video/sync-video-playlist-items';
import { planPlaylistMove } from './playlist-order/plan-playlist-move';
import { requireTupleCursor } from './require-keyset-cursor';
import { sortedKeysetPage } from './sorted-keyset-page';

/** Video slice 3: library scan, playlists (manual + smart + M3U),
 * watch state, bookmarks. Auto-MCP via video.* (ADR-0028). */

const smartRulesInput = z
  .object({
    kind: z.enum(['movie', 'show', 'other']).optional(),
    unwatched: z.boolean().optional(),
    favourite: z.boolean().optional(),
    minRating: z.number().int().min(0).max(5).optional(),
    folderContains: z.string().max(256).optional(),
    maxDurationSec: z.number().int().min(0).optional(),
    search: z.string().max(256).optional(),
  })
  .nullable();

export async function scanVideoLibraryFolder(
  userId: string,
  folder: string,
  probe: boolean,
): Promise<{ added: number; updated: number; missing: number; scanned: number }> {
  const db = requireDb();
  const { abs, rel } = resolveWorkspacePath(folder);
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  const found: Array<{ rel: string; abs: string; size: number }> = [];
  const walk = async (dir: string, depth: number): Promise<void> => {
    if (depth > 8 || found.length >= 2000) return;
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) await walk(full, depth + 1);
      else if (VIDEO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) {
        const info = await stat(full).catch((error: unknown) => {
          ignoreCaughtError(
            'walk in video library',
            error,
            'absent or unreadable path is the expected probe outcome',
          );
          return null;
        });
        if (info)
          found.push({
            abs: full,
            size: info.size,
            rel: path.relative(resolveWorkspacePath('.').abs, full).split(path.sep).join('/'),
          });
      }
    }
  };
  await walk(abs, 0);
  const existing = await db
    .select()
    .from(videoLibraryItems)
    .where(eq(videoLibraryItems.userId, userId));
  const byPath = new Map(existing.map((row) => [row.path, row]));
  let added = 0;
  let updated = 0;
  for (const file of found) {
    const parsed = parseVideoFilename(path.basename(file.rel));
    let meta: Partial<typeof videoLibraryItems.$inferInsert> = {};
    if (probe) {
      const { probeFile } = await import('./video');
      const probed = await probeFile(file.abs).catch((error: unknown) => {
        ignoreCaughtError(
          'by path in video library',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (probed) {
        const video = probed.streams.find((s) => s.kind === 'video');
        meta = {
          durationSec: probed.durationSec === null ? null : Math.round(probed.durationSec),
          container: probed.container,
          videoCodec: video?.codec ?? null,
          width: video?.width ?? null,
          height: video?.height ?? null,
          tags: probed.tags,
          title: probed.tags.title || parsed.title,
        };
      }
    }
    const values = {
      userId,
      path: file.rel,
      title: parsed.title,
      kind: parsed.kind,
      year: parsed.year,
      season: parsed.season,
      episode: parsed.episode,
      sizeBytes: Math.min(file.size, 2_147_483_647),
      missing: false,
      updatedAt: new Date(),
      ...meta,
    };
    const prior = byPath.get(file.rel);
    if (prior) {
      await db.update(videoLibraryItems).set(values).where(eq(videoLibraryItems.id, prior.id));
      updated += 1;
    } else {
      await db.insert(videoLibraryItems).values(values);
      added += 1;
    }
  }
  const foundPaths = new Set(found.map((f) => f.rel));
  let missing = 0;
  for (const row of existing) {
    if (
      (rel === '' || row.path.startsWith(`${rel}/`)) &&
      !foundPaths.has(row.path) &&
      !row.missing
    ) {
      await db
        .update(videoLibraryItems)
        .set({ missing: true, updatedAt: new Date() })
        .where(eq(videoLibraryItems.id, row.id));
      missing += 1;
    }
  }
  return { added, updated, missing, scanned: found.length };
}

export const videoLibraryProcedures = {
  libraryScan: hostProcedure
    .input(
      z.object({
        folder: z.string().max(1024).default('.'),
        probe: z.boolean().default(true),
      }),
    )
    .mutation(({ ctx, input }) =>
      scanVideoLibraryFolder(ctx.session.user.id, input.folder, input.probe),
    ),
  library: protectedProcedure
    .input(
      z
        .object({
          search: z.string().max(256).optional(),
          kind: z.enum(['movie', 'show', 'other']).optional(),
          unwatchedOnly: z.boolean().default(false),
          sort: z.enum(['title', 'recent', 'rating', 'duration']).default('title'),
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(500).optional(),
        })
        .prefault({}),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      let rows = await db
        .select()
        .from(videoLibraryItems)
        .where(eq(videoLibraryItems.userId, ctx.session.user.id))
        .orderBy(asc(videoLibraryItems.title));
      if (input.kind) rows = rows.filter((r) => r.kind === input.kind);
      if (input.unwatchedOnly) rows = rows.filter((r) => !r.watched);
      if (input.search)
        rows = rows.filter((r) =>
          `${r.title} ${r.path}`.toLowerCase().includes(input.search?.toLowerCase() ?? ''),
        );
      rows.sort((a, b) => (input.sort === 'title' ? a.id - b.id : b.id - a.id));
      if (input.sort === 'title') rows.sort((a, b) => a.title.localeCompare(b.title));
      if (input.sort === 'recent')
        rows.sort((a, b) => (b.lastPlayedAt?.getTime() ?? 0) - (a.lastPlayedAt?.getTime() ?? 0));
      if (input.sort === 'rating') rows.sort((a, b) => b.rating - a.rating);
      if (input.sort === 'duration')
        rows.sort((a, b) => (b.durationSec ?? 0) - (a.durationSec ?? 0));
      // Keyset pagination over the filtered/sorted set (§22); the
      // cursor key is the active sort value, id breaks ties.
      return sortedKeysetPage(rows, {
        cursor: requireTupleCursor(input.cursor),
        limit: input.limit ?? 200,
        direction: input.sort === 'title' ? 'asc' : 'desc',
        keyOf: (row) => ({
          key:
            input.sort === 'title'
              ? row.title
              : input.sort === 'recent'
                ? String(row.lastPlayedAt?.getTime() ?? 0).padStart(20, '0')
                : input.sort === 'rating'
                  ? String(row.rating).padStart(20, '0')
                  : String(row.durationSec ?? 0).padStart(20, '0'),
          id: String(row.id).padStart(20, '0'),
        }),
      });
    }),
  libraryStats: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(videoLibraryItems)
      .where(eq(videoLibraryItems.userId, ctx.session.user.id));
    return {
      count: rows.length,
      movies: rows.filter((r) => r.kind === 'movie').length,
      shows: rows.filter((r) => r.kind === 'show').length,
      watched: rows.filter((r) => r.watched).length,
      missing: rows.filter((r) => r.missing).length,
      totalDurationSec: rows.reduce((sum, r) => sum + (r.durationSec ?? 0), 0),
      totalSizeBytes: rows.reduce((sum, r) => sum + (r.sizeBytes ?? 0), 0),
      codecs: [...new Set(rows.map((r) => r.videoCodec).filter(Boolean))],
    };
  }),
  continueWatching: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(videoLibraryItems)
        .where(eq(videoLibraryItems.userId, ctx.session.user.id))
        .orderBy(desc(videoLibraryItems.lastPlayedAt), desc(videoLibraryItems.id));
      const watching = rows.filter((r) => r.positionSec > 30 && !r.watched && !r.missing);
      return sortedKeysetPage(watching, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 24,
        direction: 'desc',
        keyOf: (row) => ({
          key: String(row.lastPlayedAt?.getTime() ?? 0).padStart(20, '0'),
          id: String(row.id).padStart(20, '0'),
        }),
      });
    }),
  libraryUpdate: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        watched: z.boolean().optional(),
        favourite: z.boolean().optional(),
        rating: z.number().int().min(0).max(5).optional(),
        title: z.string().min(1).max(512).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const { id, ...patch } = input;
      const [row] = await db
        .update(videoLibraryItems)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(videoLibraryItems.id, id), eq(videoLibraryItems.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown library item' });
      return row;
    }),
  libraryRemove: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(videoLibraryItems)
        .where(
          and(
            eq(videoLibraryItems.id, input.id),
            eq(videoLibraryItems.userId, ctx.session.user.id),
          ),
        );
      return { removed: true };
    }),
  purgeMissing: protectedProcedure.mutation(async ({ ctx }) => {
    const db = requireDb();
    const removed = await db
      .delete(videoLibraryItems)
      .where(
        and(eq(videoLibraryItems.userId, ctx.session.user.id), eq(videoLibraryItems.missing, true)),
      )
      .returning({ id: videoLibraryItems.id });
    return { removed: removed.length };
  }),
  watchState: protectedProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        positionSec: z.number().min(0),
        durationSec: z.number().min(0).nullable().default(null),
        started: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .select()
        .from(videoLibraryItems)
        .where(
          and(
            eq(videoLibraryItems.userId, ctx.session.user.id),
            eq(videoLibraryItems.path, input.path),
          ),
        );
      if (!row) return { tracked: false };
      const watched =
        input.durationSec !== null &&
        input.durationSec > 0 &&
        input.positionSec / input.durationSec >= 0.92;
      await db
        .update(videoLibraryItems)
        .set({
          positionSec: Math.round(input.positionSec),
          watched: watched || row.watched,
          playCount: row.playCount + (input.started ? 1 : 0),
          lastPlayedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(eq(videoLibraryItems.id, row.id));
      return { tracked: true, watched };
    }),
  playlists: protectedProcedure
    .input(
      z
        .object({
          cursor: z.string().min(1).max(512).optional(),
          limit: z.number().int().min(1).max(200).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [lists, items] = await Promise.all([
        db
          .select()
          .from(videoPlaylists)
          .where(eq(videoPlaylists.userId, ctx.session.user.id))
          .orderBy(asc(videoPlaylists.name), asc(videoPlaylists.id)),
        db
          .select()
          .from(videoLibraryItems)
          .where(eq(videoLibraryItems.userId, ctx.session.user.id)),
      ]);
      const byId = new Map(items.map((item) => [item.id, item]));
      const playlists = lists.map((list) => ({
        ...list,
        items: list.smartRules
          ? items.filter((item) => matchesSmartRules(item, list.smartRules as SmartRules))
          : ((list.itemIds as number[]).map((id) => byId.get(id)).filter(Boolean) as typeof items),
      }));
      return sortedKeysetPage(playlists, {
        cursor: requireTupleCursor(input?.cursor),
        limit: input?.limit ?? 50,
        direction: 'asc',
        keyOf: (list) => ({ key: list.name, id: String(list.id).padStart(20, '0') }),
      });
    }),
  playlistCreate: protectedProcedure
    .input(
      z.object({ name: z.string().min(1).max(256), smartRules: smartRulesInput.default(null) }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(videoPlaylists)
        .values({ userId: ctx.session.user.id, name: input.name, smartRules: input.smartRules })
        .returning();
      return row;
    }),
  playlistUpdate: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        name: z.string().min(1).max(256).optional(),
        itemIds: z.array(z.number().int()).max(10_000).optional(),
        smartRules: smartRulesInput.optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const { id, ...patch } = input;
      if (patch.itemIds) {
        const owned = await db
          .select({ id: videoLibraryItems.id })
          .from(videoLibraryItems)
          .where(
            and(
              eq(videoLibraryItems.userId, ctx.session.user.id),
              inArray(videoLibraryItems.id, patch.itemIds),
            ),
          );
        if (owned.length !== new Set(patch.itemIds).size)
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown library item in playlist' });
      }
      const [row] = await db
        .update(videoPlaylists)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(videoPlaylists.id, id), eq(videoPlaylists.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown playlist' });
      await syncVideoPlaylistItems(db as never, row.id, row.itemIds);
      return row;
    }),
  /**
   * Move one item within a playlist (database.md §1 fractional
   * order keys): only the moved join row gets a new midpoint
   * `order_key`; the JSONB `item_ids` cache refreshes in the same
   * write. `beforeItemId: null` moves to the end.
   */
  playlistMoveItem: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        itemId: z.number().int().positive(),
        beforeItemId: z.number().int().positive().nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [playlist] = await db
        .select()
        .from(videoPlaylists)
        .where(and(eq(videoPlaylists.id, input.id), eq(videoPlaylists.userId, ctx.session.user.id)))
        .limit(1);
      if (!playlist) throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown playlist' });
      await syncVideoPlaylistItems(db as never, playlist.id, playlist.itemIds);
      const loadItems = () =>
        db
          .select({ id: videoPlaylistItems.itemId, orderKey: videoPlaylistItems.orderKey })
          .from(videoPlaylistItems)
          .where(eq(videoPlaylistItems.playlistId, playlist.id))
          .orderBy(asc(videoPlaylistItems.orderKey));
      let plan: ReturnType<typeof planPlaylistMove>;
      try {
        plan = planPlaylistMove(await loadItems(), input.itemId, input.beforeItemId);
      } catch {
        await syncVideoPlaylistItems(db as never, playlist.id, playlist.itemIds);
        plan = planPlaylistMove(await loadItems(), input.itemId, input.beforeItemId);
      }
      if (!plan) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Item is not movable there' });
      }
      await db
        .update(videoPlaylistItems)
        .set({ orderKey: plan.orderKey })
        .where(
          and(
            eq(videoPlaylistItems.playlistId, playlist.id),
            eq(videoPlaylistItems.itemId, input.itemId),
          ),
        );
      const [row] = await db
        .update(videoPlaylists)
        .set({ itemIds: plan.orderedIds, updatedAt: new Date() })
        .where(eq(videoPlaylists.id, playlist.id))
        .returning();
      return row;
    }),
  playlistDelete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(videoPlaylists)
        .where(
          and(eq(videoPlaylists.id, input.id), eq(videoPlaylists.userId, ctx.session.user.id)),
        );
      return { deleted: true };
    }),
  /**
   * Playlists containing a library item, read from the promoted
   * `video_playlist_items` join rows (database.md §3). Playlists are
   * reconciled first (only mismatched ones rewrite), so rows written
   * by any path answer correctly.
   */
  playlistsContainingItem: protectedProcedure
    .input(z.object({ itemId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const lists = await db
        .select({
          id: videoPlaylists.id,
          name: videoPlaylists.name,
          itemIds: videoPlaylists.itemIds,
        })
        .from(videoPlaylists)
        .where(eq(videoPlaylists.userId, ctx.session.user.id));
      if (lists.length > 0) {
        const items = await db
          .select({ playlistId: videoPlaylistItems.playlistId, itemId: videoPlaylistItems.itemId })
          .from(videoPlaylistItems)
          .where(
            inArray(
              videoPlaylistItems.playlistId,
              lists.map((row) => row.id),
            ),
          )
          .orderBy(asc(videoPlaylistItems.orderKey));
        const projected = new Map<number, number[]>();
        for (const item of items) {
          const list = projected.get(item.playlistId) ?? [];
          list.push(item.itemId);
          projected.set(item.playlistId, list);
        }
        for (const playlist of lists) {
          const stored = Array.isArray(playlist.itemIds)
            ? [...new Set(playlist.itemIds as number[])]
            : [];
          const current = projected.get(playlist.id) ?? [];
          const matches =
            stored.length === current.length && stored.every((id, index) => id === current[index]);
          if (!matches) await syncVideoPlaylistItems(db as never, playlist.id, playlist.itemIds);
        }
      }
      const containing = await db
        .select({
          playlistId: videoPlaylistItems.playlistId,
          position: sql<number>`(select count(*)::int from ${videoPlaylistItems} earlier
            where earlier.playlist_id = ${videoPlaylistItems.playlistId}
              and earlier.order_key < ${videoPlaylistItems.orderKey})`,
        })
        .from(videoPlaylistItems)
        .where(eq(videoPlaylistItems.itemId, input.itemId));
      const names = new Map(lists.map((row) => [row.id, row.name]));
      return containing
        .filter((row) => names.has(row.playlistId))
        .map((row) => ({
          playlistId: row.playlistId,
          name: names.get(row.playlistId) as string,
          position: row.position,
        }))
        .sort((a, b) => a.playlistId - b.playlistId);
    }),
  playlistExportM3u: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [list] = await db
        .select()
        .from(videoPlaylists)
        .where(
          and(eq(videoPlaylists.id, input.id), eq(videoPlaylists.userId, ctx.session.user.id)),
        );
      if (!list) throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown playlist' });
      const items = await db
        .select()
        .from(videoLibraryItems)
        .where(eq(videoLibraryItems.userId, ctx.session.user.id));
      const chosen = list.smartRules
        ? items.filter((item) => matchesSmartRules(item, list.smartRules as SmartRules))
        : (list.itemIds as number[])
            .map((id) => items.find((item) => item.id === id))
            .filter((item): item is (typeof items)[number] => Boolean(item));
      return { name: list.name, m3u: serializeM3u(chosen) };
    }),
  playlistImportM3u: hostProcedure
    .input(z.object({ name: z.string().min(1).max(256), m3u: z.string().max(2_000_000) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const entries = parseM3u(input.m3u).slice(0, 2000);
      const itemIds: number[] = [];
      for (const entry of entries) {
        const [existing] = await db
          .select()
          .from(videoLibraryItems)
          .where(
            and(
              eq(videoLibraryItems.userId, ctx.session.user.id),
              eq(videoLibraryItems.path, entry.path),
            ),
          );
        if (existing) itemIds.push(existing.id);
        else {
          const parsed = parseVideoFilename(path.basename(entry.path));
          const [created] = await db
            .insert(videoLibraryItems)
            .values({
              userId: ctx.session.user.id,
              path: entry.path,
              title: entry.title ?? parsed.title,
              kind: parsed.kind,
              year: parsed.year,
              season: parsed.season,
              episode: parsed.episode,
              durationSec: entry.durationSec === null ? null : Math.round(entry.durationSec),
            })
            .returning();
          if (created) itemIds.push(created.id);
        }
      }
      const [row] = await db
        .insert(videoPlaylists)
        .values({ userId: ctx.session.user.id, name: input.name, itemIds })
        .returning();
      if (row) await syncVideoPlaylistItems(db as never, row.id, itemIds);
      return row;
    }),
  /**
   * Keyset-paged in `(position_sec, id)` asc (database.md
   * §22): the position order this list already used, id
   * breaking equal-position ties. Owner + file filters and
   * the tuple resume are in the SQL WHERE before the
   * `limit + 1` probe; bookmark rows are hard-deleted, so
   * no deleted filter applies. Row shape is unchanged.
   */
  bookmarks: protectedProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        cursor: z.string().min(1).max(512).optional(),
        limit: z.number().int().min(1).max(200).optional(),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(videoBookmarks)
        .where(
          and(eq(videoBookmarks.userId, ctx.session.user.id), eq(videoBookmarks.path, input.path)),
        )
        .orderBy(asc(videoBookmarks.positionSec), asc(videoBookmarks.id));
      return sortedKeysetPage(rows, {
        cursor: requireTupleCursor(input.cursor),
        limit: input.limit ?? 50,
        direction: 'asc',
        keyOf: (row) => ({
          key: String(row.positionSec).padStart(20, '0'),
          id: String(row.id).padStart(20, '0'),
        }),
      });
    }),
  bookmarkAdd: protectedProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        positionSec: z.number().min(0),
        name: z.string().max(256).default(''),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(videoBookmarks)
        .values({
          userId: ctx.session.user.id,
          path: input.path,
          positionSec: Math.round(input.positionSec),
          name: input.name,
        })
        .returning();
      return row;
    }),
  bookmarkDelete: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(videoBookmarks)
        .where(
          and(eq(videoBookmarks.id, input.id), eq(videoBookmarks.userId, ctx.session.user.id)),
        );
      return { deleted: true };
    }),
};
