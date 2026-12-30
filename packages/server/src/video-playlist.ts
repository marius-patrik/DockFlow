import path from 'node:path';
import { videoBookmarks, videoLibraryItems, videoPlaylists } from '@dockflow/client/db/schema';
import { dedupePlaylistRows } from '@dockflow/client/lib/dedupe-playlist-rows';
import { filterPlaylistRows } from '@dockflow/client/lib/filter-playlist-rows';
import { matchesSmartRules } from '@dockflow/client/lib/matches-smart-rules';
import { nextPlayIndex } from '@dockflow/client/lib/next-play-index';
import { normalizeItemMetadataPatch } from '@dockflow/client/lib/normalize-item-metadata-patch';
import { parseBookmarks } from '@dockflow/client/lib/parse-bookmarks';
import { parsePlaylistText } from '@dockflow/client/lib/parse-playlist-text';
import { parseVideoFilename } from '@dockflow/client/lib/parse-video-filename';
import { playlistTotals } from '@dockflow/client/lib/playlist-totals';
import { scanDeadEntries } from '@dockflow/client/lib/scan-dead-entries';
import { serializeBookmarks } from '@dockflow/client/lib/serialize-bookmarks';
import { serializeM3u } from '@dockflow/client/lib/serialize-m3u';
import { serializeXspf } from '@dockflow/client/lib/serialize-xspf';
import { shufflePlaylistOrder } from '@dockflow/client/lib/shuffle-playlist-order';
import { sortPlaylistRows } from '@dockflow/client/lib/sort-playlist-rows';
import type { SmartRules } from '@dockflow/client/lib/video-library';
import { PLAYLIST_SORT_KEYS, type PlaylistRow } from '@dockflow/client/lib/video-playlist';
import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { hostProcedure, protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/** Video slice 13 (parity §11 + §14): playlist table operations
 * (add/remove/clear/duplicate entries, drag-reorder persistence,
 * column sort + seeded shuffle materialised, filter, dead-entry
 * scan/removal, metadata edit, M3U/XSPF export, multi-format import),
 * queue planning, bookmark export/import/rename. Auto-MCP via video.*. */

type LibraryItem = typeof videoLibraryItems.$inferSelect;

function toRow(item: LibraryItem): PlaylistRow {
  const tags = (item.tags ?? {}) as Record<string, unknown>;
  const tagText = (key: string) =>
    typeof tags[key] === 'string' && tags[key] ? String(tags[key]) : null;
  const trackRaw = Number(tags.track);
  return {
    id: item.id,
    target: item.path,
    title: item.title,
    durationSec: item.durationSec,
    artist: tagText('artist'),
    album: tagText('album'),
    track: Number.isFinite(trackRaw) && trackRaw > 0 ? trackRaw : null,
    rating: item.rating,
    watched: item.watched,
    missing: item.missing,
    kind: item.kind,
  };
}

async function loadPlaylist(userId: string, id: number) {
  const db = requireDb();
  const [list] = await db
    .select()
    .from(videoPlaylists)
    .where(and(eq(videoPlaylists.id, id), eq(videoPlaylists.userId, userId)));
  if (!list) throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown playlist' });
  const items = await db
    .select()
    .from(videoLibraryItems)
    .where(eq(videoLibraryItems.userId, userId));
  const byId = new Map(items.map((item) => [item.id, item]));
  const chosen = list.smartRules
    ? items.filter((item) => matchesSmartRules(item, list.smartRules as SmartRules))
    : ((list.itemIds as number[])
        .map((itemId) => byId.get(itemId))
        .filter(Boolean) as LibraryItem[]);
  return { db, list, items, byId, chosen };
}

async function saveItemIds(userId: string, id: number, itemIds: number[]) {
  const db = requireDb();
  const [row] = await db
    .update(videoPlaylists)
    .set({ itemIds: itemIds.slice(0, 10_000), updatedAt: new Date() })
    .where(and(eq(videoPlaylists.id, id), eq(videoPlaylists.userId, userId)))
    .returning();
  if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown playlist' });
  return row;
}

function requireManual(smartRules: unknown) {
  if (smartRules)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message:
        'Smart playlists are rule-driven; duplicate it to a manual playlist to edit entries.',
    });
}

const playlistIdInput = z.object({ id: z.number().int() });

export const videoPlaylistProcedures = {
  /** Playlist table rows (title/duration/artist/album/track/rating)
   * with optional column sort + filter, plus totals. */
  playlistTable: protectedProcedure
    .input(
      playlistIdInput.extend({
        sort: z.enum(PLAYLIST_SORT_KEYS).optional(),
        direction: z.enum(['asc', 'desc']).default('asc'),
        query: z.string().max(256).default(''),
        currentIndex: z.number().int().min(-1).default(-1),
        positionSec: z.number().min(0).default(0),
      }),
    )
    .query(async ({ ctx, input }) => {
      const { list, chosen } = await loadPlaylist(ctx.session.user.id, input.id);
      let rows = chosen.map(toRow);
      const totals = playlistTotals(rows, input.currentIndex, input.positionSec);
      if (input.sort) rows = sortPlaylistRows(rows, input.sort, input.direction);
      rows = filterPlaylistRows(rows, input.query);
      return { id: list.id, name: list.name, smart: Boolean(list.smartRules), rows, totals };
    }),
  /** Add entries (files already in the library, duplicates allowed)
   * at the end or at a position. */
  playlistAddItems: protectedProcedure
    .input(
      playlistIdInput.extend({
        itemIds: z.array(z.number().int()).min(1).max(2000),
        atIndex: z.number().int().min(0).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { list, byId } = await loadPlaylist(ctx.session.user.id, input.id);
      requireManual(list.smartRules);
      for (const itemId of input.itemIds)
        if (!byId.has(itemId))
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown library item in playlist' });
      const current = list.itemIds as number[];
      const at =
        input.atIndex === undefined ? current.length : Math.min(input.atIndex, current.length);
      const next = [...current.slice(0, at), ...input.itemIds, ...current.slice(at)];
      await saveItemIds(ctx.session.user.id, input.id, next);
      return { count: next.length };
    }),
  /** Remove entries by position (duplicates are positional). */
  playlistRemoveEntries: protectedProcedure
    .input(playlistIdInput.extend({ indices: z.array(z.number().int().min(0)).max(10_000) }))
    .mutation(async ({ ctx, input }) => {
      const { list } = await loadPlaylist(ctx.session.user.id, input.id);
      requireManual(list.smartRules);
      const drop = new Set(input.indices);
      const next = (list.itemIds as number[]).filter((_, index) => !drop.has(index));
      await saveItemIds(ctx.session.user.id, input.id, next);
      return { count: next.length, removed: (list.itemIds as number[]).length - next.length };
    }),
  playlistClear: protectedProcedure.input(playlistIdInput).mutation(async ({ ctx, input }) => {
    const { list } = await loadPlaylist(ctx.session.user.id, input.id);
    requireManual(list.smartRules);
    await saveItemIds(ctx.session.user.id, input.id, []);
    return { count: 0 };
  }),
  /** Persist a drag-reorder / any explicit entry order. */
  playlistReorder: protectedProcedure
    .input(playlistIdInput.extend({ itemIds: z.array(z.number().int()).max(10_000) }))
    .mutation(async ({ ctx, input }) => {
      const { list, byId } = await loadPlaylist(ctx.session.user.id, input.id);
      requireManual(list.smartRules);
      for (const itemId of input.itemIds)
        if (!byId.has(itemId))
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'Unknown library item in playlist' });
      await saveItemIds(ctx.session.user.id, input.id, input.itemIds);
      return { count: input.itemIds.length };
    }),
  /** Materialise a column sort or seeded shuffle into entry order. */
  playlistSortEntries: protectedProcedure
    .input(
      playlistIdInput.extend({
        sort: z.enum([...PLAYLIST_SORT_KEYS, 'shuffle']),
        direction: z.enum(['asc', 'desc']).default('asc'),
        seed: z.number().int().default(1),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { list, chosen } = await loadPlaylist(ctx.session.user.id, input.id);
      requireManual(list.smartRules);
      const rows = chosen.map(toRow);
      const ordered =
        input.sort === 'shuffle'
          ? shufflePlaylistOrder(rows, input.seed)
          : sortPlaylistRows(rows, input.sort, input.direction);
      await saveItemIds(
        ctx.session.user.id,
        input.id,
        ordered.map((row) => row.id),
      );
      return { count: ordered.length };
    }),
  /** Dead-entry scan; optionally remove missing + duplicate entries. */
  playlistClean: protectedProcedure
    .input(
      playlistIdInput.extend({
        removeDead: z.boolean().default(false),
        removeDuplicates: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const { list, chosen } = await loadPlaylist(ctx.session.user.id, input.id);
      let rows = chosen.map(toRow);
      const scan = scanDeadEntries(rows);
      let removedDuplicates = 0;
      if (input.removeDead || input.removeDuplicates) {
        requireManual(list.smartRules);
        if (input.removeDead) rows = scan.alive;
        if (input.removeDuplicates) {
          const deduped = dedupePlaylistRows(rows);
          rows = deduped.rows;
          removedDuplicates = deduped.removed;
        }
        await saveItemIds(
          ctx.session.user.id,
          input.id,
          rows.map((row) => row.id),
        );
      }
      return {
        total: chosen.length,
        dead: scan.dead.map((row) => ({ id: row.id, title: row.title, target: row.target })),
        removedDuplicates,
        remaining: rows.length,
      };
    }),
  /** Edit one entry's metadata (title/rating/artist/album/track). */
  playlistItemMetadata: protectedProcedure
    .input(
      z.object({
        itemId: z.number().int(),
        title: z.string().max(512).optional(),
        rating: z.number().optional(),
        artist: z.string().max(256).optional(),
        album: z.string().max(256).optional(),
        track: z.number().int().nullable().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const patch = normalizeItemMetadataPatch(input);
      const [existing] = await db
        .select()
        .from(videoLibraryItems)
        .where(
          and(
            eq(videoLibraryItems.id, input.itemId),
            eq(videoLibraryItems.userId, ctx.session.user.id),
          ),
        );
      if (!existing) throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown library item' });
      const tags = { ...((existing.tags ?? {}) as Record<string, unknown>) };
      if (patch.artist !== undefined) tags.artist = patch.artist;
      if (patch.album !== undefined) tags.album = patch.album;
      if (patch.track !== undefined) tags.track = patch.track;
      const [row] = await db
        .update(videoLibraryItems)
        .set({
          ...(patch.title !== undefined ? { title: patch.title } : {}),
          ...(patch.rating !== undefined ? { rating: patch.rating } : {}),
          tags,
          updatedAt: new Date(),
        })
        .where(eq(videoLibraryItems.id, input.itemId))
        .returning();
      return row ? toRow(row) : null;
    }),
  playlistExport: protectedProcedure
    .input(playlistIdInput.extend({ format: z.enum(['m3u', 'xspf']).default('m3u') }))
    .query(async ({ ctx, input }) => {
      const { list, chosen } = await loadPlaylist(ctx.session.user.id, input.id);
      const rows = chosen.map(toRow);
      return {
        name: list.name,
        format: input.format,
        text:
          input.format === 'xspf'
            ? serializeXspf(list.name, rows)
            : serializeM3u(
                rows.map((row) => ({
                  path: row.target,
                  title: row.title,
                  durationSec: row.durationSec,
                })),
              ),
      };
    }),
  /** Import M3U/PLS/XSPF/ASX/WPL/CUE playlist text as a named list;
   * unknown entries join the library (URL entries included). */
  playlistImport: hostProcedure
    .input(
      z.object({
        name: z.string().min(1).max(256),
        fileName: z.string().min(1).max(512),
        text: z.string().max(4_000_000),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const entries = parsePlaylistText(input.fileName, input.text).slice(0, 5000);
      const itemIds: number[] = [];
      for (const entry of entries) {
        const target = entry.target.replace(/^file:\/\//, '');
        const [existing] = await db
          .select()
          .from(videoLibraryItems)
          .where(
            and(
              eq(videoLibraryItems.userId, ctx.session.user.id),
              eq(videoLibraryItems.path, target),
            ),
          );
        if (existing) {
          itemIds.push(existing.id);
          continue;
        }
        const parsed = parseVideoFilename(path.basename(target.split('?')[0] ?? target));
        const [created] = await db
          .insert(videoLibraryItems)
          .values({
            userId: ctx.session.user.id,
            path: target,
            title: entry.title ?? parsed.title,
            kind: parsed.kind,
            year: parsed.year,
            season: parsed.season,
            episode: parsed.episode,
          })
          .returning();
        if (created) itemIds.push(created.id);
      }
      const [row] = await db
        .insert(videoPlaylists)
        .values({ userId: ctx.session.user.id, name: input.name, itemIds })
        .returning();
      return { playlist: row, imported: itemIds.length };
    }),
  /** Queue planning for agents: next index under repeat/shuffle/
   * skip-watched, same rules the panel runs. */
  queuePlan: protectedProcedure
    .input(
      z.object({
        length: z.number().int().min(0).max(100_000),
        current: z.number().int().min(-1),
        repeat: z.enum(['off', 'one', 'all']).default('off'),
        order: z.array(z.number().int()).max(100_000).optional(),
        watched: z.array(z.boolean()).max(100_000).optional(),
        skipWatched: z.boolean().default(false),
      }),
    )
    .query(({ input }) => ({ next: nextPlayIndex(input) })),
  bookmarkRename: protectedProcedure
    .input(z.object({ id: z.number().int(), name: z.string().max(256) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .update(videoBookmarks)
        .set({ name: input.name.trim() })
        .where(and(eq(videoBookmarks.id, input.id), eq(videoBookmarks.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown bookmark' });
      return row;
    }),
  bookmarkExport: protectedProcedure
    .input(z.object({ path: z.string().max(1024).optional() }).prefault({}))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(videoBookmarks)
        .where(
          input.path
            ? and(
                eq(videoBookmarks.userId, ctx.session.user.id),
                eq(videoBookmarks.path, input.path),
              )
            : eq(videoBookmarks.userId, ctx.session.user.id),
        )
        .orderBy(asc(videoBookmarks.path), asc(videoBookmarks.positionSec));
      return {
        count: rows.length,
        text: serializeBookmarks(
          rows.map((row) => ({ path: row.path, positionSec: row.positionSec, name: row.name })),
        ),
      };
    }),
  bookmarkImport: protectedProcedure
    .input(z.object({ text: z.string().max(4_000_000) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const bookmarks = parseBookmarks(input.text);
      const existing = await db
        .select()
        .from(videoBookmarks)
        .where(eq(videoBookmarks.userId, ctx.session.user.id));
      const seen = new Set(existing.map((row) => `${row.path} ${row.positionSec}`));
      let imported = 0;
      for (const bookmark of bookmarks) {
        const key = `${bookmark.path} ${bookmark.positionSec}`;
        if (seen.has(key)) continue;
        seen.add(key);
        await db.insert(videoBookmarks).values({ userId: ctx.session.user.id, ...bookmark });
        imported += 1;
      }
      return { imported, skipped: bookmarks.length - imported };
    }),
};
