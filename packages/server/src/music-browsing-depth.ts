import { musicHistory, musicTracks } from '@dockflow/client/db/schema';
import { albumPage } from '@dockflow/client/lib/album-page';
import { artistPage } from '@dockflow/client/lib/artist-page';
import { browsingArtistGroups } from '@dockflow/client/lib/browsing-artist-groups';
import { composerPage } from '@dockflow/client/lib/composer-page';
import { folderTree } from '@dockflow/client/lib/folder-tree';
import { genrePage } from '@dockflow/client/lib/genre-page';
import { BROWSING_COLUMNS, type BrowsingTrack } from '@dockflow/client/lib/music-browsing-depth';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Browsing depth procedures (slice 36,
 * .agents/notes/plans/music-browsing-depth.md): album/artist/genre/composer
 * pages, artist grouping toggle, folder tree and column catalogue
 * over the account library. Play counts come from music_history.
 * All auto-projected as MCP tools.
 */

async function accountTracks(userId: string): Promise<BrowsingTrack[]> {
  const db = requireDb();
  const [rows, history] = await Promise.all([
    db.select().from(musicTracks).where(eq(musicTracks.userId, userId)),
    db
      .select({ trackId: musicHistory.trackId })
      .from(musicHistory)
      .where(eq(musicHistory.userId, userId)),
  ]);
  const plays = new Map<number, number>();
  for (const entry of history) {
    if (entry.trackId !== null) plays.set(entry.trackId, (plays.get(entry.trackId) ?? 0) + 1);
  }
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    artist: row.artist,
    album: row.album,
    durationMs: row.durationMs,
    artworkUrl: row.artworkUrl,
    residency: row.residency,
    format: row.format,
    sizeBytes: row.sizeBytes,
    favourite: row.favourite,
    albumArtist: row.albumArtist,
    composer: row.composer,
    genre: row.genre,
    year: row.year,
    trackNo: row.trackNo,
    discNo: row.discNo,
    rating: row.rating,
    bpm: row.bpm,
    musicalKey: row.musicalKey,
    createdAt: row.createdAt,
    extendedMetadata: row.extendedMetadata,
    playCount: plays.get(row.id) ?? 0,
    downloaded: row.residency !== 'remote',
    location: row.location,
  }));
}

const nameInput = z.object({ name: z.string().min(1).max(300) });

export const musicBrowsingDepthProcedures = {
  browsingArtists: protectedProcedure
    .input(z.object({ mode: z.enum(['album', 'track']).default('album') }))
    .query(async ({ ctx, input }) =>
      browsingArtistGroups(await accountTracks(ctx.session.user.id), input.mode),
    ),
  albumPage: protectedProcedure
    .input(z.object({ album: z.string().min(1).max(300), artist: z.string().max(300).default('') }))
    .query(async ({ ctx, input }) =>
      albumPage(await accountTracks(ctx.session.user.id), input.album, input.artist),
    ),
  artistPage: protectedProcedure
    .input(nameInput)
    .query(async ({ ctx, input }) =>
      artistPage(await accountTracks(ctx.session.user.id), input.name),
    ),
  genrePage: protectedProcedure
    .input(nameInput)
    .query(async ({ ctx, input }) =>
      genrePage(await accountTracks(ctx.session.user.id), input.name),
    ),
  composerPage: protectedProcedure
    .input(nameInput)
    .query(async ({ ctx, input }) =>
      composerPage(await accountTracks(ctx.session.user.id), input.name),
    ),
  folderTree: protectedProcedure.query(async ({ ctx }) =>
    folderTree(await accountTracks(ctx.session.user.id)),
  ),
  browsingColumns: protectedProcedure.query(() => [...BROWSING_COLUMNS]),
};
