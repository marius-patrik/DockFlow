import { dedupeTrackIds } from '@dockflow/client/lib/dedupe-track-ids';
import { evaluateSmartPlaylist } from '@dockflow/client/lib/evaluate-smart-playlist';
import { exportPlaylistPls } from '@dockflow/client/lib/export-playlist-pls';
import { exportPlaylistXspf } from '@dockflow/client/lib/export-playlist-xspf';
import { exportTrackList } from '@dockflow/client/lib/export-track-list';
import { matchPlaylistEntries } from '@dockflow/client/lib/match-playlist-entries';
import { mergeTrackIds } from '@dockflow/client/lib/merge-track-ids';
import { parsePlaylistFile } from '@dockflow/client/lib/parse-playlist-file';
import { parseSmartPlaylistRules } from '@dockflow/client/lib/parse-smart-playlist-rules';
import { playlistStats } from '@dockflow/client/lib/playlist-stats';
import { sortPlaylistTracks } from '@dockflow/client/lib/sort-playlist-tracks';
import type { ParsedPlaylistFile } from '@dockflow/plugin-music/functions/music-playlist-io';
import { PLAYLIST_SORT_FIELDS } from '@dockflow/plugin-music/functions/music-playlist-tools';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { musicHistory, musicPlaylists, musicTracks } from './db/schema';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music slice 14: playlist import/export + playlist tools
 * (.agents/plans/music-app.md). Import parses M3U/M3U8, PLS, XSPF,
 * CSV/TSV tracklists (Spotify/Apple Music exports), JSON, plain-text
 * lists and iTunes/Music library XML (every embedded playlist),
 * matches entries against the owned library with a confidence report,
 * and creates manual playlists from the matched tracks only —
 * unmatched entries are reported, never guessed in. Export covers
 * M3U8/CSV/JSON/XSPF/PLS; merge/dedupe/permanent-sort/stats operate
 * on owned playlists. Pure logic in `packages/client/src/lib/music-playlist-io.ts`
 * and `packages/client/src/lib/music-playlist-tools.ts`; every procedure
 * auto-projects as an MCP tool.
 */

type PlaylistRow = typeof musicPlaylists.$inferSelect;
type TrackRow = typeof musicTracks.$inferSelect;

const contentInput = z.string().min(1).max(8_000_000);
const filenameInput = z.string().max(500).nullable().default(null);
const basePathInput = z.string().max(2000).nullable().default(null);

async function ownedTracks(userId: string): Promise<TrackRow[]> {
  const db = requireDb();
  return db.select().from(musicTracks).where(eq(musicTracks.userId, userId));
}

async function ownedPlaylist(userId: string, id: number): Promise<PlaylistRow> {
  const db = requireDb();
  const [playlist] = await db
    .select()
    .from(musicPlaylists)
    .where(and(eq(musicPlaylists.id, id), eq(musicPlaylists.userId, userId)))
    .limit(1);
  if (!playlist) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
  return playlist;
}

async function resolvedTrackIds(userId: string, playlist: PlaylistRow): Promise<number[]> {
  if (playlist.kind !== 'smart') {
    return Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
  }
  const rules = parseSmartPlaylistRules(playlist.rules);
  if (!rules) return [];
  const db = requireDb();
  const [tracks, history] = await Promise.all([
    ownedTracks(userId),
    db
      .select()
      .from(musicHistory)
      .where(eq(musicHistory.userId, userId))
      .orderBy(desc(musicHistory.playedAt), desc(musicHistory.id))
      .limit(5000),
  ]);
  const plays = new Map<number, number>();
  const lastPlayed = new Map<number, Date>();
  for (const entry of history) {
    if (entry.trackId == null) continue;
    plays.set(entry.trackId, (plays.get(entry.trackId) ?? 0) + 1);
    if (!lastPlayed.has(entry.trackId)) lastPlayed.set(entry.trackId, entry.playedAt);
  }
  const enriched = tracks.map((track) => ({
    ...track,
    plays: plays.get(track.id) ?? 0,
    lastPlayedAt: lastPlayed.get(track.id) ?? null,
  }));
  return evaluateSmartPlaylist(enriched, rules).map((track) => track.id);
}

async function orderedTracks(userId: string, ids: number[]): Promise<TrackRow[]> {
  if (ids.length === 0) return [];
  const db = requireDb();
  const rows = await db
    .select()
    .from(musicTracks)
    .where(and(eq(musicTracks.userId, userId), inArray(musicTracks.id, ids)));
  const byId = new Map(rows.map((track) => [track.id, track]));
  return ids.map((id) => byId.get(id)).filter((track): track is TrackRow => track !== undefined);
}

function importReport(parsed: ParsedPlaylistFile, tracks: TrackRow[]) {
  return {
    format: parsed.format,
    playlists: parsed.playlists.map((playlist) => {
      const matches = matchPlaylistEntries(playlist.entries, tracks);
      const matched = matches.filter((match) => match.trackId != null);
      return {
        name: playlist.name,
        total: playlist.entries.length,
        matchedCount: matched.length,
        unmatchedCount: matches.length - matched.length,
        matches: matched.slice(0, 100).map((match) => ({
          title: match.entry.title,
          artist: match.entry.artist,
          trackId: match.trackId,
          confidence: match.confidence,
          method: match.method,
        })),
        unmatched: matches
          .filter((match) => match.trackId == null)
          .slice(0, 100)
          .map((match) => ({
            title: match.entry.title,
            artist: match.entry.artist,
            album: match.entry.album,
          })),
      };
    }),
  };
}

function fallbackName(filename: string | null): string {
  const stem = filename
    ?.split(/[\\/]/)
    .pop()
    ?.replace(/\.[^.]+$/, '')
    .trim();
  return (stem || 'Imported playlist').slice(0, 200);
}

export const musicPlaylistIoProcedures = {
  previewPlaylistImport: protectedProcedure
    .input(z.object({ content: contentInput, filename: filenameInput, basePath: basePathInput }))
    .mutation(async ({ ctx, input }) => {
      const parsed = parsePlaylistFile(input.content, {
        filename: input.filename,
        basePath: input.basePath,
      });
      const tracks = await ownedTracks(ctx.session.user.id);
      return importReport(parsed, tracks);
    }),
  importPlaylistFile: protectedProcedure
    .input(
      z.object({
        content: contentInput,
        filename: filenameInput,
        basePath: basePathInput,
        name: z.string().min(1).max(200).nullable().default(null),
        skipDuplicates: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const parsed = parsePlaylistFile(input.content, {
        filename: input.filename,
        basePath: input.basePath,
      });
      const tracks = await ownedTracks(userId);
      const db = requireDb();
      const created: Array<{
        id: number;
        name: string;
        total: number;
        matchedCount: number;
        unmatchedCount: number;
      }> = [];
      for (const playlist of parsed.playlists) {
        const matches = matchPlaylistEntries(playlist.entries, tracks);
        const matchedIds = matches
          .map((match) => match.trackId)
          .filter((id): id is number => id != null);
        const trackIds = input.skipDuplicates ? dedupeTrackIds(matchedIds).trackIds : matchedIds;
        const name = (
          parsed.playlists.length === 1 && input.name
            ? input.name
            : playlist.name || input.name || fallbackName(input.filename)
        ).slice(0, 200);
        const [row] = await db
          .insert(musicPlaylists)
          .values({ userId, name, trackIds, kind: 'manual' })
          .returning();
        if (!row) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR' });
        created.push({
          id: row.id,
          name: row.name,
          total: playlist.entries.length,
          matchedCount: trackIds.length,
          unmatchedCount: playlist.entries.length - matchedIds.length,
        });
      }
      return { format: parsed.format, created };
    }),
  exportPlaylistFile: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        format: z.enum(['m3u8', 'csv', 'json', 'xspf', 'pls']).default('xspf'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const playlist = await ownedPlaylist(userId, input.id);
      const ids = await resolvedTrackIds(userId, playlist);
      const tracks = await orderedTracks(userId, ids);
      const content =
        input.format === 'xspf'
          ? exportPlaylistXspf(tracks, playlist.name)
          : input.format === 'pls'
            ? exportPlaylistPls(tracks, playlist.name)
            : exportTrackList(tracks, input.format, playlist.name);
      return {
        filename: `${playlist.name.replace(/[^\w-]+/g, '-')}.${input.format}`,
        content,
        count: tracks.length,
      };
    }),
  mergePlaylists: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.number().int()).min(2).max(20),
        name: z.string().min(1).max(200),
        skipDuplicates: z.boolean().default(true),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const lists: number[][] = [];
      for (const id of input.ids) {
        lists.push(await resolvedTrackIds(userId, await ownedPlaylist(userId, id)));
      }
      const trackIds = mergeTrackIds(lists, input.skipDuplicates).slice(0, 5000);
      const db = requireDb();
      const [row] = await db
        .insert(musicPlaylists)
        .values({ userId, name: input.name, trackIds, kind: 'manual' })
        .returning();
      return row;
    }),
  dedupePlaylist: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const playlist = await ownedPlaylist(userId, input.id);
      if (playlist.kind === 'smart') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Snapshot the smart playlist first; its tracks come from rules',
        });
      }
      const current = Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
      const { trackIds, removedCount } = dedupeTrackIds(current);
      const db = requireDb();
      const [row] = await db
        .update(musicPlaylists)
        .set({ trackIds, updatedAt: new Date() })
        .where(and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, userId)))
        .returning();
      return { playlist: row, removedCount };
    }),
  sortPlaylist: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        field: z.enum(PLAYLIST_SORT_FIELDS),
        direction: z.enum(['asc', 'desc']).default('asc'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const playlist = await ownedPlaylist(userId, input.id);
      if (playlist.kind === 'smart') {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Snapshot the smart playlist first; its tracks come from rules',
        });
      }
      const current = Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
      const tracks = await orderedTracks(userId, current);
      const sortedIds = sortPlaylistTracks(tracks, input.field, input.direction).map(
        (track) => track.id,
      );
      // Keep ids whose track row vanished at the end rather than dropping them.
      const missing = current.filter((id) => !sortedIds.includes(id));
      const db = requireDb();
      const [row] = await db
        .update(musicPlaylists)
        .set({ trackIds: [...sortedIds, ...missing], updatedAt: new Date() })
        .where(and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, userId)))
        .returning();
      return row;
    }),
  playlistStats: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const playlist = await ownedPlaylist(userId, input.id);
      const ids = await resolvedTrackIds(userId, playlist);
      const tracks = await orderedTracks(userId, ids);
      return {
        ...playlistStats(tracks),
        duplicateCount: dedupeTrackIds(ids).removedCount,
        kind: playlist.kind,
      };
    }),
};
