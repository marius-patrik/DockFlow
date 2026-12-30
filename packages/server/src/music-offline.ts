import { createHash } from 'node:crypto';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { musicPlaylists, musicTracks } from '@dockflow/client/db/schema';
import { buildOfflinePlan } from '@dockflow/client/lib/build-offline-plan';
import { buildPortablePlaylist } from '@dockflow/client/lib/build-portable-playlist';
import { evaluateSmartPlaylist } from '@dockflow/client/lib/evaluate-smart-playlist';
import { isOfflineQuality } from '@dockflow/client/lib/is-offline-quality';
import {
  OFFLINE_QUALITIES,
  OFFLINE_QUALITY_KBPS,
  type OfflineQuality,
  type OfflineScopeKind,
} from '@dockflow/client/lib/music-offline';
import { offlineCollections } from '@dockflow/client/lib/offline-collections';
import { parseSmartPlaylistRules } from '@dockflow/client/lib/parse-smart-playlist-rules';
import { playlistCollection } from '@dockflow/client/lib/playlist-collection';
import { portableExportPaths } from '@dockflow/client/lib/portable-export-paths';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { hostProcedure, protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music slice 19: offline & downloads. The server resolves download
 * plans (album/artist/playlist/smart/favourites at a quality tier),
 * serves quality transcodes from an on-disk cache
 * (`data/music/transcode-cache/`, filled by `handleMusicStream`
 * `?quality=`), reports storage, and builds portable-export and
 * phone-sync manifests. The client cache itself (Cache Storage) is
 * panel-side. Every procedure auto-projects as an MCP tool.
 */

export const TRANSCODE_CACHE_DIR = path.join(process.cwd(), 'data', 'music', 'transcode-cache');

const qualityInput = z.enum(OFFLINE_QUALITIES);
const scopeInput = z.object({
  kind: z.enum(['album', 'artist', 'playlist', 'favourites', 'smart']),
  key: z.string().max(500).default(''),
  quality: qualityInput.default('normal'),
});

type TrackRow = typeof musicTracks.$inferSelect;

async function userTracks(userId: string): Promise<TrackRow[]> {
  const db = requireDb();
  return db.select().from(musicTracks).where(eq(musicTracks.userId, userId));
}

async function resolveScope(
  userId: string,
  kind: OfflineScopeKind,
  key: string,
): Promise<{ label: string; tracks: TrackRow[] }> {
  const tracks = await userTracks(userId);
  switch (kind) {
    case 'album':
      return { label: key, tracks: tracks.filter((track) => track.album === key) };
    case 'artist':
      return {
        label: key,
        tracks: tracks.filter((track) => (track.albumArtist || track.artist) === key),
      };
    case 'favourites':
      return { label: 'Favourites', tracks: tracks.filter((track) => track.favourite) };
    case 'playlist':
    case 'smart': {
      const db = requireDb();
      const [playlist] = await db
        .select()
        .from(musicPlaylists)
        .where(and(eq(musicPlaylists.id, Number(key)), eq(musicPlaylists.userId, userId)))
        .limit(1);
      if (!playlist) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
      if (playlist.kind === 'smart') {
        const rules = parseSmartPlaylistRules(playlist.rules);
        return {
          label: playlist.name,
          tracks: rules ? evaluateSmartPlaylist(tracks, rules) : [],
        };
      }
      const byId = new Map(tracks.map((track) => [track.id, track]));
      const ids = Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
      return {
        label: playlist.name,
        tracks: ids.map((id) => byId.get(id)).filter((track) => track !== undefined),
      };
    }
  }
}

/** Cached AAC transcode for a server-resident track at a quality
 *  tier; renders with ffmpeg on first request, then serves the file. */
export async function transcodeCacheFile(
  location: string,
  quality: Exclude<OfflineQuality, 'original'>,
): Promise<string> {
  const info = await stat(location);
  const hash = createHash('sha256')
    .update(`${location}:${info.size}:${info.mtimeMs}:${quality}`)
    .digest('hex')
    .slice(0, 32);
  await mkdir(TRANSCODE_CACHE_DIR, { recursive: true });
  const target = path.join(TRANSCODE_CACHE_DIR, `${hash}-${quality}.m4a`);
  if (await Bun.file(target).exists()) return target;
  const staging = `${target}.tmp-${process.pid}`;
  const proc = Bun.spawn(
    [
      process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg',
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-i',
      location,
      '-vn',
      '-c:a',
      'aac',
      '-b:a',
      `${OFFLINE_QUALITY_KBPS[quality]}k`,
      '-movflags',
      '+faststart',
      '-f',
      'mp4',
      staging,
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const [stderr, code] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
  if (code !== 0) {
    await rm(staging, { force: true });
    throw new Error(`Transcode failed: ${stderr.trim().slice(-300) || `exit ${code}`}`);
  }
  await rename(staging, target);
  return target;
}

async function directoryUsage(dir: string): Promise<{ bytes: number; files: number }> {
  const names = await readdir(dir).catch((error: unknown) => {
    ignoreCaughtError(
      'directory usage in music offline',
      error,
      'best-effort teardown; the primary outcome is already decided',
    );
    return [] as string[];
  });
  let bytes = 0;
  let files = 0;
  for (const name of names) {
    const info = await stat(path.join(dir, name)).catch((error: unknown) => {
      ignoreCaughtError(
        'names in music offline',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
      return null;
    });
    if (info?.isFile()) {
      bytes += info.size;
      files += 1;
    }
  }
  return { bytes, files };
}

export const musicOfflineProcedures = {
  /** Downloadable collections (albums, artists, playlists, smart
   *  playlists, favourites) with per-quality size estimates. */
  offlineCollections: protectedProcedure.query(async ({ ctx }) => {
    const userId = ctx.session.user.id;
    const tracks = await userTracks(userId);
    const db = requireDb();
    const playlists = await db
      .select()
      .from(musicPlaylists)
      .where(eq(musicPlaylists.userId, userId));
    const playlistCollections = [];
    for (const playlist of playlists) {
      const { tracks: scoped } = await resolveScope(
        userId,
        playlist.kind === 'smart' ? 'smart' : 'playlist',
        String(playlist.id),
      );
      playlistCollections.push(playlistCollection(playlist, scoped));
    }
    return [...playlistCollections, ...offlineCollections(tracks)].filter(
      (collection) => collection.trackIds.length > 0,
    );
  }),

  /** Concrete download plan for one collection at one quality. */
  offlinePlan: protectedProcedure.input(scopeInput).query(async ({ ctx, input }) => {
    const { label, tracks } = await resolveScope(ctx.session.user.id, input.kind, input.key);
    return { label, quality: input.quality, ...buildOfflinePlan(tracks, input.quality) };
  }),

  /** Server storage: library bytes by residency/format + transcode cache. */
  offlineStorage: protectedProcedure.query(async ({ ctx }) => {
    const tracks = await userTracks(ctx.session.user.id);
    const byResidency = new Map<string, { bytes: number; tracks: number }>();
    const byFormat = new Map<string, { bytes: number; tracks: number }>();
    for (const track of tracks) {
      const residency = byResidency.get(track.residency) ?? { bytes: 0, tracks: 0 };
      residency.bytes += track.sizeBytes ?? 0;
      residency.tracks += 1;
      byResidency.set(track.residency, residency);
      const format = (track.format ?? 'unknown').toLowerCase();
      const entry = byFormat.get(format) ?? { bytes: 0, tracks: 0 };
      entry.bytes += track.sizeBytes ?? 0;
      entry.tracks += 1;
      byFormat.set(format, entry);
    }
    return {
      libraryBytes: tracks.reduce((sum, track) => sum + (track.sizeBytes ?? 0), 0),
      trackCount: tracks.length,
      byResidency: [...byResidency.entries()].map(([residency, entry]) => ({
        residency,
        ...entry,
      })),
      byFormat: [...byFormat.entries()]
        .map(([format, entry]) => ({ format, ...entry }))
        .sort((a, b) => b.bytes - a.bytes),
      transcodeCache: await directoryUsage(TRANSCODE_CACHE_DIR),
    };
  }),

  /**
   * Empty the server transcode cache (originals are untouched). The
   * cache is shared across accounts, so clearing it is host-gated
   * like the other filesystem/download operations (importFromHost,
   * uploadToLibrary, acquireFromLink).
   */
  clearTranscodeCache: hostProcedure.mutation(async () => {
    const before = await directoryUsage(TRANSCODE_CACHE_DIR);
    await rm(TRANSCODE_CACHE_DIR, { recursive: true, force: true });
    await mkdir(TRANSCODE_CACHE_DIR, { recursive: true });
    return { clearedBytes: before.bytes, clearedFiles: before.files };
  }),

  /** Portable folder/USB export manifest: `Artist/Album/01 - Title`
   *  paths + an M3U8 playlist; the panel zips the files client-side. */
  portableExport: protectedProcedure.input(scopeInput).query(async ({ ctx, input }) => {
    const { label, tracks } = await resolveScope(ctx.session.user.id, input.kind, input.key);
    const paths = portableExportPaths(tracks, input.quality);
    const byId = new Map(tracks.map((track) => [track.id, track]));
    const playlist = buildPortablePlaylist(
      label,
      paths.map((entry) => {
        const track = byId.get(entry.trackId);
        return {
          path: entry.path,
          title: track?.title ?? '',
          artist: track?.artist ?? '',
          durationMs: track?.durationMs ?? null,
        };
      }),
    );
    return {
      label,
      quality: input.quality,
      entries: paths,
      playlistFilename: `${label.replace(/[\\/:*?"<>|]/g, '_') || 'playlist'}.m3u8`,
      playlist,
      skipped: tracks.length - paths.length,
    };
  }),

  /** Phone sync manifest over the local network: collection plans with
   *  stream URLs the phone fetches after signing in (QR in panel). */
  syncManifest: protectedProcedure
    .input(z.object({ quality: qualityInput.default('normal') }))
    .query(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const tracks = await userTracks(userId);
      const downloadable = tracks.filter((track) => track.residency === 'server');
      return {
        quality: input.quality,
        generatedAt: new Date().toISOString(),
        trackCount: downloadable.length,
        totalBytes: buildOfflinePlan(downloadable, input.quality).totalBytes,
        collections: offlineCollections(tracks).map((collection) => ({
          kind: collection.kind,
          key: collection.key,
          label: collection.label,
          trackCount: collection.downloadableIds.length,
          bytes: collection.totalBytes[input.quality],
        })),
        note: 'Open Dockflow on the phone on the same network, sign in, and download from Music → Offline. Stream URLs require your session.',
      };
    }),
};

export { isOfflineQuality };
