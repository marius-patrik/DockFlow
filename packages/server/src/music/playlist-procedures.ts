import { musicPlaylists } from '@dockflow/client/db/schema';
import {
  normalizePlaylistDetails,
  recordPlaylistChange,
  sortPlaylistsForSidebar,
} from '@dockflow/client/lib/music-playlist-depth';
import {
  evaluateSmartPlaylist,
  SMART_PLAYLIST_TEMPLATES,
  type SmartPlaylistRules,
} from '@dockflow/client/lib/music-smart-playlist';
import { TRPCError } from '@trpc/server';
import { and, asc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { emitMusicAutomationEvent } from '../music-automation';
import { protectedProcedure, requireDb } from '../procedure';
import { enrichedLibraryTracks } from './enriched-library-tracks';
import { ownedTrackIds } from './owned-track-ids';
import { resolvedPlaylistTrackIds } from './resolved-playlist-track-ids';
import { smartRulesInput } from './smart-rules-input';

/** Manual + smart playlist procedures. */
export const musicPlaylistProcedures = {
  playlists: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(musicPlaylists)
      .where(eq(musicPlaylists.userId, ctx.session.user.id))
      .orderBy(asc(musicPlaylists.createdAt), asc(musicPlaylists.id));
    const visible = rows
      .map((row) => ({ ...row, details: normalizePlaylistDetails(row.details) }))
      .filter((row) => !row.details.deletedAt);
    const sorted = sortPlaylistsForSidebar(visible);
    if (!sorted.some((row) => row.kind === 'smart')) return sorted;
    const enriched = await enrichedLibraryTracks(ctx.session.user.id);
    return Promise.all(
      sorted.map(async (row) => ({
        ...row,
        trackIds: await resolvedPlaylistTrackIds(ctx.session.user.id, row, enriched),
      })),
    );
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
      emitMusicAutomationEvent(ctx.session.user.id, 'playlist.updated', {
        playlistId: row.id,
        name: row.name,
        change: 'tracks-replaced',
        trackCount: trackIds.length,
      });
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
        emitMusicAutomationEvent(ctx.session.user.id, 'playlist.updated', {
          playlistId: row.id,
          name: row.name,
          change: 'tracks-added',
          added: additions.length,
        });
      }
      return row;
    }),
};
