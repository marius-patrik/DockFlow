import { musicPlaylistItems, musicPlaylists } from '../db/schema';
import { evaluateSmartPlaylist } from '@dockflow/client/lib/evaluate-smart-playlist';
import {
  SMART_PLAYLIST_TEMPLATES,
  type SmartPlaylistRules,
} from '@dockflow/client/lib/music-smart-playlist';
import { normalizePlaylistDetails } from '@dockflow/client/lib/normalize-playlist-details';
import { recordPlaylistChange } from '@dockflow/client/lib/record-playlist-change';
import { sortPlaylistsForSidebar } from '@dockflow/client/lib/sort-playlists-for-sidebar';
import { TRPCError } from '@trpc/server';
import { and, asc, eq, gt, inArray, or, sql } from 'drizzle-orm';
import { z } from 'zod';
import { decodeKeysetCursor } from '../decode-keyset-cursor';
import { emitMusicAutomationEvent } from '../music-automation';
import { protectedProcedure } from '../procedure';
import { requireDb } from '../require-db';
import { enrichedLibraryTracks } from './enriched-library-tracks';
import { ownedTrackIds } from './owned-track-ids';
import { resolvedPlaylistTrackIds } from './resolved-playlist-track-ids';
import { smartRulesInput } from './smart-rules-input';
import { syncMusicPlaylistItems } from './sync-music-playlist-items';
import { musicPlaylistsKeysetPage } from '../music-playlists-keyset-page';
import { planPlaylistMove } from '../playlist-order/plan-playlist-move';

/** Manual + smart playlist procedures. */
export const musicPlaylistProcedures = {
  /**
   * One keyset page of playlists (database.md §22), oldest-first
   * on `(created_at, id)`; pass the returned `nextCursor` back as
   * `cursor` for the next page. Trashed playlists ride the cursor
   * ordering but are excluded from `items`, and smart playlists
   * resolve their track ids for this page only. Display order
   * (pinned first, then name) is applied by the client over the
   * complete paged set (`fetchAllMusicPlaylistPages`).
   */
  playlists: protectedProcedure
    .input(
      z
        .object({
          limit: z.number().int().min(1).max(500).optional(),
          cursor: z.string().min(1).max(512).optional(),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const limit = input?.limit ?? 200;
      const cursor = input?.cursor ? decodeKeysetCursor(input.cursor) : null;
      const cursorId = cursor ? Number(cursor.id) : null;
      if (cursor && (!Number.isInteger(cursorId) || (cursorId as number) < 1)) {
        throw new Error('Invalid pagination cursor');
      }
      const db = requireDb();
      const rows = await db
        .select()
        .from(musicPlaylists)
        .where(
          and(
            eq(musicPlaylists.userId, ctx.session.user.id),
            cursor
              ? or(
                  gt(musicPlaylists.createdAt, new Date(cursor.createdAt)),
                  and(
                    eq(musicPlaylists.createdAt, new Date(cursor.createdAt)),
                    gt(musicPlaylists.id, cursorId as number),
                  ),
                )
              : undefined,
          ),
        )
        .orderBy(asc(musicPlaylists.createdAt), asc(musicPlaylists.id))
        .limit(limit + 1);
      const page = musicPlaylistsKeysetPage(
        rows.map((row) => ({ ...row, details: normalizePlaylistDetails(row.details) })),
        limit,
        (row) => !row.details.deletedAt,
      );
      if (!page.items.some((row) => row.kind === 'smart')) {
        return { items: page.items, nextCursor: page.nextCursor };
      }
      const enriched = await enrichedLibraryTracks(ctx.session.user.id);
      return {
        items: await Promise.all(
          page.items.map(async (row) => ({
            ...row,
            trackIds: await resolvedPlaylistTrackIds(ctx.session.user.id, row, enriched),
          })),
        ),
        nextCursor: page.nextCursor,
      };
    }),
  smartPlaylistTemplates: protectedProcedure.query(() => SMART_PLAYLIST_TEMPLATES),
  previewSmartPlaylist: protectedProcedure
    .input(z.object({ rules: smartRulesInput }))
    .mutation(async ({ ctx, input }) => {
      const tracks = await enrichedLibraryTracks(ctx.session.user.id);
      const matched = evaluateSmartPlaylist(tracks, input.rules as SmartPlaylistRules);
      return { count: matched.length, trackIds: matched.map((track) => track.id) };
    }),
  createSmartPlaylist: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(200),
        rules: smartRulesInput.optional(),
        templateId: z.string().max(100).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const template = input.templateId
        ? SMART_PLAYLIST_TEMPLATES.find((entry) => entry.id === input.templateId)
        : undefined;
      if (input.templateId && !template) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Smart playlist template not found' });
      }
      const rules = template?.rules ?? input.rules;
      if (!rules) throw new TRPCError({ code: 'BAD_REQUEST', message: 'Rules required' });
      const db = requireDb();
      const [row] = await db
        .insert(musicPlaylists)
        .values({
          userId: ctx.session.user.id,
          name: input.name,
          trackIds: [],
          kind: 'smart',
          rules,
        })
        .returning();
      emitMusicAutomationEvent(ctx.session.user.id, 'playlist.created', {
        playlistId: row!.id,
        name: row!.name,
        kind: 'smart',
      });
      return {
        ...row,
        trackIds: await resolvedPlaylistTrackIds(ctx.session.user.id, row!),
      };
    }),
  updateSmartPlaylistRules: protectedProcedure
    .input(z.object({ id: z.number().int(), rules: smartRulesInput }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .update(musicPlaylists)
        .set({ rules: input.rules, updatedAt: new Date() })
        .where(
          and(
            eq(musicPlaylists.id, input.id),
            eq(musicPlaylists.userId, ctx.session.user.id),
            eq(musicPlaylists.kind, 'smart'),
          ),
        )
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Smart playlist not found' });
      return {
        ...row,
        trackIds: await resolvedPlaylistTrackIds(ctx.session.user.id, row),
      };
    }),
  /** Export a smart playlist as a static manual snapshot. */
  snapshotSmartPlaylist: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [source] = await db
        .select()
        .from(musicPlaylists)
        .where(and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, ctx.session.user.id)))
        .limit(1);
      if (!source) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
      const trackIds = await resolvedPlaylistTrackIds(ctx.session.user.id, source);
      const [row] = await db
        .insert(musicPlaylists)
        .values({
          userId: ctx.session.user.id,
          name: `${source.name} snapshot`.slice(0, 200),
          trackIds,
          kind: 'manual',
        })
        .returning();
      if (row) await syncMusicPlaylistItems(db as never, row.id, trackIds);
      return row;
    }),
  createPlaylist: protectedProcedure
    .input(
      z.object({
        name: z.string().min(1).max(200),
        trackIds: z.array(z.number().int()).max(5000).default([]),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const trackIds = await ownedTrackIds(ctx.session.user.id, input.trackIds);
      const [row] = await db
        .insert(musicPlaylists)
        .values({ userId: ctx.session.user.id, name: input.name, trackIds })
        .returning();
      if (row) {
        await syncMusicPlaylistItems(db as never, row.id, trackIds);
        emitMusicAutomationEvent(ctx.session.user.id, 'playlist.created', {
          playlistId: row.id,
          name: row.name,
          kind: 'manual',
        });
      }
      return row;
    }),
  renamePlaylist: protectedProcedure
    .input(z.object({ id: z.number().int(), name: z.string().min(1).max(200) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .update(musicPlaylists)
        .set({ name: input.name, updatedAt: new Date() })
        .where(and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, ctx.session.user.id)))
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
      emitMusicAutomationEvent(ctx.session.user.id, 'playlist.updated', {
        playlistId: row.id,
        name: row.name,
        change: 'renamed',
      });
      return row;
    }),
  deletePlaylist: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [source] = await db
        .select()
        .from(musicPlaylists)
        .where(and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, ctx.session.user.id)))
        .limit(1);
      if (!source) return { ok: true };
      const at = new Date().toISOString();
      const details = recordPlaylistChange(
        { ...normalizePlaylistDetails(source.details), deletedAt: at },
        {
          at,
          action: 'trashed',
          actorId: ctx.session.user.id,
          name: source.name,
          trackIds: Array.isArray(source.trackIds) ? (source.trackIds as number[]) : [],
        },
      );
      await db
        .update(musicPlaylists)
        .set({ details, updatedAt: new Date() })
        .where(eq(musicPlaylists.id, input.id));
      return { ok: true, trashed: true };
    }),
  duplicatePlaylist: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [source] = await db
        .select()
        .from(musicPlaylists)
        .where(and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, ctx.session.user.id)))
        .limit(1);
      if (!source) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
      const [row] = await db
        .insert(musicPlaylists)
        .values({
          userId: ctx.session.user.id,
          name: `${source.name} copy`.slice(0, 200),
          trackIds: source.trackIds,
          kind: source.kind,
          rules: source.rules,
          details: {
            ...normalizePlaylistDetails(source.details),
            deletedAt: null,
            history: [],
            activity: [],
          },
        })
        .returning();
      if (row && row.kind !== 'smart') {
        await syncMusicPlaylistItems(db as never, row.id, row.trackIds);
      }
      return row;
    }),
  /** Replace a playlist's ordered track list (add/remove/reorder/dedupe
   * all funnel here); ids not owned by the account are dropped. */
  setPlaylistTracks: protectedProcedure
    .input(z.object({ id: z.number().int(), trackIds: z.array(z.number().int()).max(5000) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const trackIds = await ownedTrackIds(ctx.session.user.id, input.trackIds);
      const [row] = await db
        .update(musicPlaylists)
        .set({ trackIds, updatedAt: new Date() })
        .where(
          and(
            eq(musicPlaylists.id, input.id),
            eq(musicPlaylists.userId, ctx.session.user.id),
            eq(musicPlaylists.kind, 'manual'),
          ),
        )
        .returning();
      if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
      await syncMusicPlaylistItems(db as never, row.id, trackIds);
      emitMusicAutomationEvent(ctx.session.user.id, 'playlist.updated', {
        playlistId: row.id,
        name: row.name,
        change: 'tracks-replaced',
        trackCount: trackIds.length,
      });
      return row;
    }),
  /**
   * Move one track within a manual playlist (database.md §1
   * fractional order keys): only the moved join row gets a new
   * midpoint `order_key`; siblings keep theirs. The JSONB
   * `track_ids` read cache refreshes from the new order in the
   * same write. `beforeTrackId: null` moves to the end.
   */
  movePlaylistTrack: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        trackId: z.number().int().positive(),
        beforeTrackId: z.number().int().positive().nullable(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [playlist] = await db
        .select()
        .from(musicPlaylists)
        .where(
          and(
            eq(musicPlaylists.id, input.id),
            eq(musicPlaylists.userId, ctx.session.user.id),
            eq(musicPlaylists.kind, 'manual'),
          ),
        )
        .limit(1);
      if (!playlist) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
      await syncMusicPlaylistItems(db as never, playlist.id, playlist.trackIds);
      const items = await db
        .select({ id: musicPlaylistItems.trackId, orderKey: musicPlaylistItems.orderKey })
        .from(musicPlaylistItems)
        .where(eq(musicPlaylistItems.playlistId, playlist.id))
        .orderBy(asc(musicPlaylistItems.orderKey));
      let plan: ReturnType<typeof planPlaylistMove>;
      try {
        plan = planPlaylistMove(items, input.trackId, input.beforeTrackId);
      } catch {
        // Neighbours exhausted: rebalance to spread keys, then retry once.
        await syncMusicPlaylistItems(db as never, playlist.id, playlist.trackIds);
        const rebalanced = await db
          .select({ id: musicPlaylistItems.trackId, orderKey: musicPlaylistItems.orderKey })
          .from(musicPlaylistItems)
          .where(eq(musicPlaylistItems.playlistId, playlist.id))
          .orderBy(asc(musicPlaylistItems.orderKey));
        plan = planPlaylistMove(rebalanced, input.trackId, input.beforeTrackId);
      }
      if (!plan) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Track is not movable there' });
      }
      await db
        .update(musicPlaylistItems)
        .set({ orderKey: plan.orderKey })
        .where(
          and(
            eq(musicPlaylistItems.playlistId, playlist.id),
            eq(musicPlaylistItems.trackId, input.trackId),
          ),
        );
      const [row] = await db
        .update(musicPlaylists)
        .set({ trackIds: plan.orderedIds, updatedAt: new Date() })
        .where(eq(musicPlaylists.id, playlist.id))
        .returning();
      return row;
    }),
  addToPlaylist: protectedProcedure
    .input(z.object({ id: z.number().int(), trackIds: z.array(z.number().int()).min(1).max(500) }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [playlist] = await db
        .select()
        .from(musicPlaylists)
        .where(and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, ctx.session.user.id)))
        .limit(1);
      if (!playlist) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
      if (playlist.kind === 'smart') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Smart playlists update from their rules',
        });
      }
      const existing = Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
      const additions = await ownedTrackIds(ctx.session.user.id, input.trackIds);
      const [row] = await db
        .update(musicPlaylists)
        .set({ trackIds: [...existing, ...additions].slice(0, 5000), updatedAt: new Date() })
        .where(eq(musicPlaylists.id, input.id))
        .returning();
      if (row) {
        await syncMusicPlaylistItems(db as never, row.id, row.trackIds);
        emitMusicAutomationEvent(ctx.session.user.id, 'playlist.updated', {
          playlistId: row.id,
          name: row.name,
          change: 'tracks-added',
          added: additions.length,
        });
      }
      return row;
    }),
  /**
   * Playlists containing a track, read from the promoted
   * `music_playlist_items` join rows (database.md §3). Manual
   * playlists are reconciled first (only mismatched ones rewrite), so
   * rows written by any path — including before the projection
   * existed — answer correctly; smart playlists stay rule-derived
   * and are not join-row members.
   */
  playlistsContainingTrack: protectedProcedure
    .input(z.object({ trackId: z.number().int().positive() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const manual = await db
        .select({
          id: musicPlaylists.id,
          name: musicPlaylists.name,
          trackIds: musicPlaylists.trackIds,
        })
        .from(musicPlaylists)
        .where(
          and(eq(musicPlaylists.userId, ctx.session.user.id), eq(musicPlaylists.kind, 'manual')),
        );
      if (manual.length > 0) {
        const items = await db
          .select({
            playlistId: musicPlaylistItems.playlistId,
            trackId: musicPlaylistItems.trackId,
          })
          .from(musicPlaylistItems)
          .where(
            inArray(
              musicPlaylistItems.playlistId,
              manual.map((row) => row.id),
            ),
          )
          .orderBy(asc(musicPlaylistItems.orderKey));
        const projected = new Map<number, number[]>();
        for (const item of items) {
          const list = projected.get(item.playlistId) ?? [];
          list.push(item.trackId);
          projected.set(item.playlistId, list);
        }
        for (const playlist of manual) {
          const stored = Array.isArray(playlist.trackIds)
            ? [...new Set(playlist.trackIds as number[])]
            : [];
          const current = projected.get(playlist.id) ?? [];
          const matches =
            stored.length === current.length && stored.every((id, index) => id === current[index]);
          if (!matches) await syncMusicPlaylistItems(db as never, playlist.id, playlist.trackIds);
        }
      }
      const containing = await db
        .select({
          playlistId: musicPlaylistItems.playlistId,
          // Rank derived from the fractional key: count of earlier
          // siblings, so the API position survives key-only moves.
          position: sql<number>`(select count(*)::int from ${musicPlaylistItems} earlier
            where earlier.playlist_id = ${musicPlaylistItems.playlistId}
              and earlier.order_key < ${musicPlaylistItems.orderKey})`,
        })
        .from(musicPlaylistItems)
        .where(eq(musicPlaylistItems.trackId, input.trackId));
      const names = new Map(manual.map((row) => [row.id, row.name]));
      return containing
        .filter((row) => names.has(row.playlistId))
        .map((row) => ({
          playlistId: row.playlistId,
          name: names.get(row.playlistId) as string,
          position: row.position,
        }))
        .sort((a, b) => a.playlistId - b.playlistId);
    }),
};
