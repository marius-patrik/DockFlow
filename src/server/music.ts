import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, gte, inArray, lt } from 'drizzle-orm';
import { z } from 'zod';
import {
  musicAcquisitions,
  musicHistory,
  musicPlaylists,
  musicQueue,
  musicTracks,
} from '../db/schema';
import { exportTrackList, libraryStatistics, rankByPlays } from '../lib/music-library';
import {
  groupMusicFacet,
  MUSIC_METADATA_FIELDS,
  metadataFromFilename,
  metadataFromProbeTags,
  normalizeMusicMetadata,
  normalizeMusicMetadataPatch,
} from '../lib/music-metadata';
import {
  evaluateSmartPlaylist,
  parseSmartPlaylistRules,
  SMART_FIELDS,
  SMART_OPERATORS,
  SMART_PLAYLIST_TEMPLATES,
  type SmartPlaylistRules,
} from '../lib/music-smart-playlist';
import {
  exportMusicHistory,
  filterMusicHistory,
  MUSIC_STATS_PERIODS,
  musicListeningStats,
} from '../lib/music-stats';
import { auth } from './auth';
import { fetchUpstream } from './fetch-upstream';
import { effectiveHost } from './hosts/effective-host';
import { remoteList } from './hosts/remote-files';
import { fetchRemoteToCache, remoteStat } from './hosts/remote-source';
import { musicAnalysisProcedures } from './music-analysis';
import { musicAutomixProcedures } from './music-automix';
import {
  classifyAcquisitionInput,
  fetchLyrics,
  foldText,
  searchCatalogue,
} from './music-catalogue';
import { musicCreationProcedures } from './music-creation';
import { musicDeviceProcedures } from './music-devices';
import { musicDiscoveryProcedures } from './music-discovery';
import { musicEnrichmentProcedures } from './music-enrichment';
import { isOfflineQuality, musicOfflineProcedures, transcodeCacheFile } from './music-offline';
import { musicPlaylistIoProcedures } from './music-playlist-io';
import { musicPodcastProcedures } from './music-podcast';
import { musicRadioProcedures } from './music-radio';
import { musicSocialProcedures } from './music-social';
import { trackWaveformPeaks } from './music-waveform';
import { hostProcedure, protectedProcedure, requireDb, t } from './procedure';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from './workspace-path';

/**
 * Music slice 1 (docs/plans/music-app.md): catalogue search
 * (MusicBrainz/Deezer/iTunes), LRCLIB lyrics, library with client-device
 * or server-DB residency, WebAudio playback client-side, acquisition
 * pipeline (magnet via aria2, YouTube via yt-dlp, free-provider/HTTP
 * direct) into the content-addressed object store. Every procedure is
 * auto-projected as an MCP tool (ADR-0028).
 */

const OBJECTS_DIR = path.join(process.cwd(), 'data', 'music', 'objects');
const STAGING_DIR = path.join(process.cwd(), 'data', 'music', 'staging');
const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
const AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.m4a',
  '.aac',
  '.flac',
  '.ogg',
  '.opus',
  '.wav',
  '.webm',
  '.aiff',
  '.wma',
]);

function ytDlpPath(): string {
  return (
    process.env.YT_DLP_BIN ??
    path.join(process.env.HOME ?? '/home/hatch', 'workspace/tools/music/yt-dlp')
  );
}

async function runCommand(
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

async function probeAudio(file: string) {
  const result = await runCommand(
    ['ffprobe', '-v', 'quiet', '-print_format', 'json', '-show_format', '-show_streams', file],
    30_000,
  );
  if (result.code !== 0) return null;
  try {
    const parsed = JSON.parse(result.stdout) as {
      format?: { duration?: string; format_name?: string; tags?: Record<string, string> };
      streams?: Array<{ codec_type?: string; tags?: Record<string, string> }>;
    };
    const streamTags = parsed.streams?.find((stream) => stream.codec_type === 'audio')?.tags ?? {};
    return {
      ...metadataFromProbeTags({ ...streamTags, ...(parsed.format?.tags ?? {}) }),
      durationMs: parsed.format?.duration
        ? Math.round(Number(parsed.format.duration) * 1000)
        : undefined,
      format: parsed.format?.format_name,
    };
  } catch {
    return null;
  }
}

async function importAudioFile(
  userId: string,
  file: string,
  fallback: { title: string; artist?: string; source: string },
): Promise<number> {
  const info = await stat(file);
  if (info.size > MAX_AUDIO_BYTES) throw new Error('Audio file exceeds 200 MB cap');
  const bytes = await Bun.file(file).arrayBuffer();
  const hash = createHash('sha256').update(new Uint8Array(bytes)).digest('hex');
  const ext = path.extname(file).toLowerCase() || '.mp3';
  await mkdir(OBJECTS_DIR, { recursive: true });
  const objectPath = path.join(OBJECTS_DIR, `${hash}${ext}`);
  if (!(await Bun.file(objectPath).exists())) await rename(file, objectPath);
  const probe = await probeAudio(objectPath);
  const fromName = metadataFromFilename(path.basename(file));
  const db = requireDb();
  const [row] = await db
    .insert(musicTracks)
    .values({
      userId,
      title: probe?.title ?? fromName.title ?? fallback.title,
      artist: probe?.artist ?? fromName.artist ?? fallback.artist ?? '',
      album: probe?.album ?? fromName.album ?? '',
      durationMs: probe?.durationMs ?? null,
      isrc: probe?.isrc ?? null,
      albumArtist: probe?.albumArtist ?? '',
      composer: probe?.composer ?? '',
      genre: probe?.genre ?? '',
      year: probe?.year ?? null,
      trackNo: probe?.trackNo ?? fromName.trackNo ?? null,
      discNo: probe?.discNo ?? null,
      rating: probe?.rating ?? 0,
      bpm: probe?.bpm ?? null,
      musicalKey: probe?.musicalKey ?? '',
      residency: 'server',
      location: objectPath,
      format: probe?.format ?? ext.slice(1),
      sizeBytes: info.size,
      source: fallback.source,
    })
    .returning({ id: musicTracks.id });
  if (!row) throw new Error('Import failed');
  return row.id;
}

async function findAudioFiles(dir: string): Promise<string[]> {
  const found: string[] = [];
  for (const entry of await readdir(dir, { withFileTypes: true }).catch(() => [])) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) found.push(...(await findAudioFiles(full)));
    else if (AUDIO_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) found.push(full);
  }
  return found;
}

async function acquire(
  userId: string,
  input: string,
): Promise<{ jobId: number; trackIds: number[] }> {
  const kind = classifyAcquisitionInput(input);
  const db = requireDb();
  const [job] = await db
    .insert(musicAcquisitions)
    .values({ userId, kind, input, status: 'downloading' })
    .returning({ id: musicAcquisitions.id });
  if (!job) throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'Job creation failed' });
  const staging = path.join(STAGING_DIR, randomUUID());
  await mkdir(staging, { recursive: true });
  try {
    if (kind === 'youtube') {
      const result = await runCommand(
        [
          ytDlpPath(),
          '-f',
          'bestaudio',
          '--no-playlist',
          '--max-filesize',
          '200M',
          '-o',
          path.join(staging, '%(title)s.%(ext)s'),
          input.trim(),
        ],
        10 * 60_000,
      );
      if (result.code !== 0) throw new Error(`yt-dlp failed: ${result.stderr.slice(-300)}`);
    } else if (kind === 'magnet') {
      const result = await runCommand(
        [
          'aria2c',
          '--seed-time=0',
          '--bt-stop-timeout=600',
          '--max-connection-per-server=8',
          `--dir=${staging}`,
          input.trim(),
        ],
        15 * 60_000,
      );
      if (result.code !== 0) throw new Error(`aria2 failed: ${result.stderr.slice(-300)}`);
    } else {
      const url = new URL(input.trim());
      if (!['http:', 'https:'].includes(url.protocol))
        throw new Error('Only http(s) links, magnets and YouTube links');
      const result = await fetchUpstream(url.href, {
        maxBytes: MAX_AUDIO_BYTES,
        timeoutMs: 120_000,
      });
      if (result.status < 200 || result.status >= 300)
        throw new Error(`Download returned ${result.status}`);
      const name = path.basename(url.pathname) || 'download.mp3';
      await Bun.write(path.join(staging, name), result.body);
    }
    const files = await findAudioFiles(staging);
    if (!files.length) throw new Error('No audio files found in download');
    const trackIds: number[] = [];
    for (const file of files.slice(0, 100)) {
      trackIds.push(
        await importAudioFile(userId, file, {
          title: path.basename(file, path.extname(file)),
          source: kind,
        }),
      );
    }
    await db
      .update(musicAcquisitions)
      .set({ status: 'done', trackId: trackIds[0] ?? null, updatedAt: new Date() })
      .where(eq(musicAcquisitions.id, job.id));
    return { jobId: job.id, trackIds };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    await db
      .update(musicAcquisitions)
      .set({ status: 'failed', error: message, updatedAt: new Date() })
      .where(eq(musicAcquisitions.id, job.id));
    throw new TRPCError({ code: 'BAD_REQUEST', message });
  } finally {
    await rm(staging, { recursive: true, force: true }).catch(() => {});
  }
}

/** Keep only ids the account owns, preserving order and duplicates. */
async function ownedTrackIds(userId: string, ids: number[]): Promise<number[]> {
  if (!ids.length) return [];
  const db = requireDb();
  const rows = await db
    .select({ id: musicTracks.id })
    .from(musicTracks)
    .where(and(eq(musicTracks.userId, userId), inArray(musicTracks.id, [...new Set(ids)])));
  const owned = new Set(rows.map((row) => row.id));
  return ids.filter((id) => owned.has(id));
}

const smartRulesInput = z.object({
  match: z.enum(['all', 'any']).default('all'),
  rules: z
    .array(
      z.object({
        field: z.enum(SMART_FIELDS),
        operator: z.enum(SMART_OPERATORS),
        value: z.union([z.string().max(500), z.number(), z.boolean()]),
      }),
    )
    .max(50),
  limit: z.number().int().min(1).max(5000).nullable().default(null),
  limitBy: z.enum(['mostRecent', 'leastRecent', 'mostPlayed', 'random']).default('mostRecent'),
});

/** Library tracks enriched with play count + last played (smart rules). */
async function enrichedLibraryTracks(userId: string) {
  const db = requireDb();
  const [tracks, history] = await Promise.all([
    db.select().from(musicTracks).where(eq(musicTracks.userId, userId)),
    db
      .select()
      .from(musicHistory)
      .where(eq(musicHistory.userId, userId))
      .orderBy(desc(musicHistory.playedAt))
      .limit(5000),
  ]);
  const plays = new Map<number, number>();
  const lastPlayed = new Map<number, Date>();
  for (const entry of history) {
    if (entry.trackId == null) continue;
    plays.set(entry.trackId, (plays.get(entry.trackId) ?? 0) + 1);
    if (!lastPlayed.has(entry.trackId)) lastPlayed.set(entry.trackId, entry.playedAt);
  }
  return tracks.map((track) => ({
    ...track,
    plays: plays.get(track.id) ?? 0,
    lastPlayedAt: lastPlayed.get(track.id) ?? null,
  }));
}

/** Resolve a playlist row to its current track ids; smart playlists
 *  evaluate their rules live so they always reflect the library. */
async function resolvedPlaylistTrackIds(
  userId: string,
  playlist: { kind: string; rules: unknown; trackIds: unknown },
  enriched?: Awaited<ReturnType<typeof enrichedLibraryTracks>>,
): Promise<number[]> {
  if (playlist.kind !== 'smart') {
    return Array.isArray(playlist.trackIds) ? (playlist.trackIds as number[]) : [];
  }
  const rules = parseSmartPlaylistRules(playlist.rules);
  if (!rules) return [];
  const tracks = enriched ?? (await enrichedLibraryTracks(userId));
  return evaluateSmartPlaylist(tracks, rules).map((track) => track.id);
}

const trackInput = z.object({
  title: z.string().min(1).max(500),
  artist: z.string().max(500).default(''),
  album: z.string().max(500).default(''),
  durationMs: z.number().int().nullable().optional(),
  isrc: z.string().max(32).nullable().optional(),
  artworkUrl: z.string().max(2000).nullable().optional(),
  previewUrl: z.string().max(4000).nullable().optional(),
  albumArtist: z.string().max(500).default(''),
  composer: z.string().max(500).default(''),
  genre: z.string().max(500).default(''),
  year: z.number().int().min(1000).max(9999).nullable().optional(),
  trackNo: z.number().int().min(1).max(9999).nullable().optional(),
  discNo: z.number().int().min(1).max(999).nullable().optional(),
  rating: z.number().int().min(0).max(5).default(0),
  bpm: z.number().int().min(20).max(400).nullable().optional(),
  musicalKey: z.string().max(32).default(''),
  externalRefs: z
    .array(z.object({ provider: z.string(), id: z.string(), url: z.string() }))
    .default([]),
});

export const musicRouter = t.router({
  ...musicRadioProcedures,
  ...musicPodcastProcedures,
  ...musicAnalysisProcedures,
  ...musicAutomixProcedures,
  ...musicCreationProcedures,
  ...musicPlaylistIoProcedures,
  ...musicDiscoveryProcedures,
  ...musicEnrichmentProcedures,
  ...musicSocialProcedures,
  ...musicDeviceProcedures,
  ...musicOfflineProcedures,
  catalogueSearch: protectedProcedure
    .input(
      z.object({
        query: z.string().min(1).max(200),
        limit: z.number().int().min(1).max(50).default(25),
      }),
    )
    .query(({ input }) => searchCatalogue(input.query, input.limit)),
  lyrics: protectedProcedure
    .input(z.object({ artist: z.string().max(500), title: z.string().max(500) }))
    .query(({ input }) => fetchLyrics(input.artist, input.title)),
  youtubeMatch: hostProcedure
    .input(z.object({ artist: z.string().max(500), title: z.string().max(500) }))
    .query(async ({ input }) => {
      const query = `${input.artist} ${input.title}`.trim();
      const result = await runCommand(
        [ytDlpPath(), '--flat-playlist', '--dump-json', `ytsearch6:${query}`],
        60_000,
      );
      if (result.code !== 0) {
        throw new TRPCError({
          code: 'BAD_GATEWAY',
          message: `YouTube match failed: ${result.stderr.slice(-200)}`,
        });
      }
      const candidates = result.stdout
        .split('\n')
        .filter(Boolean)
        .map((line) => {
          try {
            const entry = JSON.parse(line) as {
              id: string;
              title: string;
              channel?: string;
              uploader?: string;
              duration?: number;
            };
            const channel = entry.channel ?? entry.uploader ?? '';
            let score = 0;
            if (foldText(entry.title).includes(foldText(input.title))) score += 40;
            if (foldText(channel).includes(foldText(input.artist).split(' ')[0] ?? '')) score += 30;
            if (/official|vevo|topic/i.test(channel)) score += 20;
            return {
              id: entry.id,
              title: entry.title,
              channel,
              durationMs: entry.duration ? entry.duration * 1000 : null,
              url: `https://www.youtube.com/watch?v=${entry.id}`,
              score,
            };
          } catch {
            return null;
          }
        })
        .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
        .sort((a, b) => b.score - a.score);
      return candidates;
    }),
  library: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    return db
      .select()
      .from(musicTracks)
      .where(eq(musicTracks.userId, ctx.session.user.id))
      .orderBy(desc(musicTracks.createdAt))
      .limit(1000);
  }),
  addToLibrary: protectedProcedure.input(trackInput).mutation(async ({ ctx, input }) => {
    const db = requireDb();
    const [row] = await db
      .insert(musicTracks)
      .values({ userId: ctx.session.user.id, ...input, residency: 'remote', source: 'catalogue' })
      .returning();
    return row;
  }),
  registerClientTrack: protectedProcedure
    .input(
      trackInput.extend({
        relPath: z.string().min(1).max(1000),
        sizeBytes: z.number().int().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(musicTracks)
        .values({
          userId: ctx.session.user.id,
          title: input.title,
          artist: input.artist,
          album: input.album,
          durationMs: input.durationMs ?? null,
          artworkUrl: input.artworkUrl ?? null,
          isrc: input.isrc ?? null,
          ...normalizeMusicMetadata(input),
          residency: 'client',
          location: input.relPath,
          sizeBytes: input.sizeBytes ?? null,
          source: 'client-device',
        })
        .returning();
      return row;
    }),
  /**
   * SSH slice 4: import audio from a file or folder on the selected
   * host (workspace path on Local, remote root-relative path on SSH).
   * Remote files materialise into the content-addressed store, so
   * playback/streaming is identical to an upload.
   */
  importFromHost: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ ctx, input }) => {
      const host = await effectiveHost(ctx.session.user.id);
      const trackIds: number[] = [];
      const importOne = async (rel: string) => {
        if (!AUDIO_EXTENSIONS.has(path.posix.extname(rel).toLowerCase())) return;
        let file: string;
        if (host.kind === 'ssh') {
          const fetched = await fetchRemoteToCache(host, rel, {
            cacheDir: path.join(STAGING_DIR, 'remote'),
            maxBytes: MAX_AUDIO_BYTES,
          });
          file = fetched.abs;
        } else {
          const resolved = resolveWorkspacePath(rel);
          await assertWorkspacePathAllowed(resolved.abs, { forbidInternalDirs: true });
          file = resolved.abs;
        }
        const staging = path.join(STAGING_DIR, randomUUID());
        await mkdir(staging, { recursive: true });
        try {
          const copy = path.join(staging, path.posix.basename(rel));
          await Bun.write(copy, Bun.file(file));
          trackIds.push(
            await importAudioFile(ctx.session.user.id, copy, {
              title: path.posix.basename(rel, path.posix.extname(rel)),
              source: host.kind === 'ssh' ? 'ssh-host' : 'workspace',
            }),
          );
        } finally {
          await rm(staging, { recursive: true, force: true }).catch(() => {});
        }
      };
      if (host.kind === 'ssh') {
        const info = await remoteStat(host, input.path).catch(() => null);
        if (!info) throw new TRPCError({ code: 'NOT_FOUND', message: `Not found: ${input.path}` });
        if (!info.isDirectory) {
          await importOne(info.rel);
        } else {
          const walk = async (dir: string, depth: number): Promise<void> => {
            if (depth > 6 || trackIds.length >= 500) return;
            const listing = await remoteList(host, dir);
            for (const entry of listing.entries) {
              if (entry.type === 'directory') await walk(entry.path, depth + 1);
              else await importOne(entry.path);
            }
          };
          await walk(info.rel, 0);
        }
      } else {
        const { abs } = resolveWorkspacePath(input.path);
        await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
        const info = await stat(abs).catch(() => null);
        if (!info) throw new TRPCError({ code: 'NOT_FOUND', message: `Not found: ${input.path}` });
        if (info.isDirectory()) {
          for (const file of (await findAudioFiles(abs)).slice(0, 500)) {
            const rel = path.relative(process.cwd(), file);
            await importOne(rel);
          }
        } else {
          await importOne(input.path);
        }
      }
      if (!trackIds.length)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No audio files found there' });
      return { trackIds };
    }),
  uploadToLibrary: hostProcedure
    .input(
      z.object({ filename: z.string().min(1).max(500), base64: z.string().max(64 * 1024 * 1024) }),
    )
    .mutation(async ({ ctx, input }) => {
      const staging = path.join(STAGING_DIR, randomUUID());
      await mkdir(staging, { recursive: true });
      try {
        const safeName = path.basename(input.filename);
        const file = path.join(staging, safeName);
        await Bun.write(file, Buffer.from(input.base64, 'base64'));
        const trackId = await importAudioFile(ctx.session.user.id, file, {
          title: path.basename(safeName, path.extname(safeName)),
          source: 'upload',
        });
        return { trackId };
      } finally {
        await rm(staging, { recursive: true, force: true }).catch(() => {});
      }
    }),
  removeFromLibrary: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(musicTracks)
        .where(and(eq(musicTracks.id, input.id), eq(musicTracks.userId, ctx.session.user.id)));
      return { ok: true };
    }),
  toggleFavourite: protectedProcedure
    .input(z.object({ id: z.number().int(), favourite: z.boolean() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .update(musicTracks)
        .set({ favourite: input.favourite })
        .where(and(eq(musicTracks.id, input.id), eq(musicTracks.userId, ctx.session.user.id)));
      return { ok: true };
    }),
  updateTrackMetadata: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.number().int()).min(1).max(500),
        patch: z.record(
          z.enum(MUSIC_METADATA_FIELDS),
          z.union([z.string().max(2000), z.number(), z.null()]),
        ),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const ids = await ownedTrackIds(ctx.session.user.id, input.ids);
      if (!ids.length) throw new TRPCError({ code: 'NOT_FOUND', message: 'Tracks not found' });
      const patch = normalizeMusicMetadataPatch(input.patch);
      if (!Object.keys(patch).length)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No metadata changes' });
      const db = requireDb();
      const rows = await db
        .update(musicTracks)
        .set(patch)
        .where(and(eq(musicTracks.userId, ctx.session.user.id), inArray(musicTracks.id, ids)))
        .returning();
      return { updated: rows.length, tracks: rows };
    }),
  metadataFacets: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const tracks = await db
      .select()
      .from(musicTracks)
      .where(eq(musicTracks.userId, ctx.session.user.id));
    const summarise = (facet: 'genre' | 'composer' | 'year' | 'decade') =>
      groupMusicFacet(tracks, facet).map((group) => ({
        label: group.label,
        trackIds: group.tracks.map((track) => track.id),
        count: group.tracks.length,
        totalDurationMs: group.totalDurationMs,
      }));
    return {
      genres: summarise('genre'),
      composers: summarise('composer'),
      years: summarise('year'),
      decades: summarise('decade'),
    };
  }),
  playlists: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(musicPlaylists)
      .where(eq(musicPlaylists.userId, ctx.session.user.id))
      .orderBy(musicPlaylists.createdAt);
    if (!rows.some((row) => row.kind === 'smart')) return rows;
    const enriched = await enrichedLibraryTracks(ctx.session.user.id);
    return Promise.all(
      rows.map(async (row) => ({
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
      return {
        ...row,
        trackIds: await resolvedPlaylistTrackIds(ctx.session.user.id, row),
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
      return row;
    }),
  deletePlaylist: protectedProcedure
    .input(z.object({ id: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      await db
        .delete(musicPlaylists)
        .where(
          and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, ctx.session.user.id)),
        );
      return { ok: true };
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
      return row;
    }),
  queue: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const [row] = await db
      .select()
      .from(musicQueue)
      .where(eq(musicQueue.userId, ctx.session.user.id))
      .limit(1);
    return (
      row ?? {
        userId: ctx.session.user.id,
        items: [],
        currentIndex: -1,
        contextLabel: '',
        shuffle: false,
        repeat: 'off',
        updatedAt: new Date(),
      }
    );
  }),
  setQueue: protectedProcedure
    .input(
      z.object({
        items: z
          .array(
            z.object({
              trackId: z.number().int().nullable(),
              title: z.string().min(1).max(500),
              artist: z.string().max(500),
              artworkUrl: z.string().max(2000).nullable(),
              url: z.string().max(4000).nullable(),
              durationMs: z.number().int().nullable(),
            }),
          )
          .max(1000),
        currentIndex: z.number().int().min(-1).max(999),
        contextLabel: z.string().max(200).default(''),
        shuffle: z.boolean().default(false),
        repeat: z.enum(['off', 'all', 'one']).default('off'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const values = {
        userId: ctx.session.user.id,
        items: input.items,
        currentIndex: Math.min(input.currentIndex, input.items.length - 1),
        contextLabel: input.contextLabel,
        shuffle: input.shuffle,
        repeat: input.repeat,
        updatedAt: new Date(),
      };
      const [row] = await db
        .insert(musicQueue)
        .values(values)
        .onConflictDoUpdate({ target: musicQueue.userId, set: values })
        .returning();
      return row;
    }),
  recordPlay: protectedProcedure
    .input(
      z.object({
        trackId: z.number().int().nullable().default(null),
        title: z.string().min(1).max(500),
        artist: z.string().max(500).default(''),
        album: z.string().max(500).default(''),
        artworkUrl: z.string().max(2000).nullable().default(null),
        contextLabel: z.string().max(200).default(''),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [row] = await db
        .insert(musicHistory)
        .values({ userId: ctx.session.user.id, ...input })
        .returning();
      return row;
    }),
  history: protectedProcedure
    .input(
      z
        .object({
          limit: z.number().int().min(1).max(500).default(50),
          query: z.string().max(200).default(''),
          period: z.enum(MUSIC_STATS_PERIODS).default('all'),
        })
        .optional(),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(musicHistory)
        .where(eq(musicHistory.userId, ctx.session.user.id))
        .orderBy(desc(musicHistory.playedAt))
        .limit(5000);
      return filterMusicHistory(rows, {
        period: input?.period ?? 'all',
        query: input?.query ?? '',
      }).slice(0, input?.limit ?? 50);
    }),
  exportHistory: protectedProcedure
    .input(
      z.object({
        format: z.enum(['csv', 'json']).default('json'),
        query: z.string().max(200).default(''),
        period: z.enum(MUSIC_STATS_PERIODS).default('all'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const rows = await db
        .select()
        .from(musicHistory)
        .where(eq(musicHistory.userId, ctx.session.user.id))
        .orderBy(desc(musicHistory.playedAt))
        .limit(20000);
      const scoped = filterMusicHistory(rows, { period: input.period, query: input.query });
      return {
        filename: `dockflow-history.${input.format}`,
        count: scoped.length,
        content: exportMusicHistory(scoped, input.format),
      };
    }),
  deleteHistory: protectedProcedure
    .input(
      z.object({
        scope: z.enum(['all', 'before', 'range']),
        before: z.string().datetime().optional(),
        from: z.string().datetime().optional(),
        to: z.string().datetime().optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const userId = ctx.session.user.id;
      let condition = eq(musicHistory.userId, userId);
      if (input.scope === 'before') {
        if (!input.before) throw new TRPCError({ code: 'BAD_REQUEST', message: 'before required' });
        condition = and(condition, lt(musicHistory.playedAt, new Date(input.before))) ?? condition;
      }
      if (input.scope === 'range') {
        if (!input.from || !input.to) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: 'from and to required' });
        }
        condition =
          and(
            condition,
            gte(musicHistory.playedAt, new Date(input.from)),
            lt(musicHistory.playedAt, new Date(input.to)),
          ) ?? condition;
      }
      const deleted = await db
        .delete(musicHistory)
        .where(condition)
        .returning({ id: musicHistory.id });
      return { deleted: deleted.length };
    }),
  statistics: protectedProcedure
    .input(z.object({ period: z.enum(MUSIC_STATS_PERIODS).default('all') }).optional())
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const period = input?.period ?? 'all';
      const [tracks, history] = await Promise.all([
        db.select().from(musicTracks).where(eq(musicTracks.userId, ctx.session.user.id)),
        db
          .select()
          .from(musicHistory)
          .where(eq(musicHistory.userId, ctx.session.user.id))
          .orderBy(desc(musicHistory.playedAt))
          .limit(20000),
      ]);
      const scoped = filterMusicHistory(history, { period });
      const plays = new Map<number, number>();
      for (const entry of scoped) {
        if (entry.trackId != null) plays.set(entry.trackId, (plays.get(entry.trackId) ?? 0) + 1);
      }
      return {
        ...libraryStatistics(tracks),
        totalPlays: scoped.length,
        listening: musicListeningStats(history, tracks, period),
        mostPlayed: rankByPlays(tracks, plays, 20).map(({ track, plays: count }) => ({
          track,
          plays: count,
        })),
        recentlyPlayed: history.slice(0, 20),
        recentlyAdded: [...tracks]
          .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
          .slice(0, 20),
      };
    }),
  exportLibrary: protectedProcedure
    .input(z.object({ format: z.enum(['m3u8', 'csv', 'json']).default('json') }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const tracks = await db
        .select()
        .from(musicTracks)
        .where(eq(musicTracks.userId, ctx.session.user.id));
      return {
        filename: `dockflow-library.${input.format}`,
        content: exportTrackList(tracks, input.format, 'Dockflow library'),
      };
    }),
  exportPlaylist: protectedProcedure
    .input(
      z.object({
        id: z.number().int(),
        format: z.enum(['m3u8', 'csv', 'json']).default('m3u8'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [playlist] = await db
        .select()
        .from(musicPlaylists)
        .where(and(eq(musicPlaylists.id, input.id), eq(musicPlaylists.userId, ctx.session.user.id)))
        .limit(1);
      if (!playlist) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
      const ids = await resolvedPlaylistTrackIds(ctx.session.user.id, playlist);
      const tracks = ids.length
        ? await db
            .select()
            .from(musicTracks)
            .where(and(eq(musicTracks.userId, ctx.session.user.id), inArray(musicTracks.id, ids)))
        : [];
      const byId = new Map(tracks.map((track) => [track.id, track]));
      const ordered = ids
        .map((id) => byId.get(id))
        .filter((track): track is NonNullable<typeof track> => Boolean(track));
      return {
        filename: `${playlist.name.replace(/[^\w-]+/g, '-')}.${input.format}`,
        content: exportTrackList(ordered, input.format, playlist.name),
      };
    }),
  acquireFromLink: hostProcedure
    .input(z.object({ input: z.string().min(4).max(4000), attested: z.literal(true) }))
    .mutation(({ ctx, input }) => acquire(ctx.session.user.id, input.input)),
  waveform: protectedProcedure
    .input(
      z.object({
        trackId: z.number().int(),
        buckets: z.number().int().min(24).max(960).default(240),
      }),
    )
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [track] = await db
        .select()
        .from(musicTracks)
        .where(and(eq(musicTracks.id, input.trackId), eq(musicTracks.userId, ctx.session.user.id)))
        .limit(1);
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      if (track.residency !== 'server' || !track.location)
        return { peaks: [] as number[], residency: track.residency };
      const info = await stat(track.location).catch(() => null);
      if (!info) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track file missing' });
      const peaks = await trackWaveformPeaks(
        track.location,
        `${track.location}:${info.size}:${info.mtimeMs}`,
        input.buckets,
      );
      return { peaks, residency: track.residency };
    }),
  acquisitions: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    return db
      .select()
      .from(musicAcquisitions)
      .where(eq(musicAcquisitions.userId, ctx.session.user.id))
      .orderBy(desc(musicAcquisitions.createdAt))
      .limit(50);
  }),
});

/** Range streaming for server-resident tracks: GET /api/music/stream/:id */
export async function handleMusicStream(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match = url.pathname.match(/^\/api\/music\/stream\/(\d+)$/);
  if (!match) return null;
  const session = await auth.api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  const db = requireDb();
  const [track] = await db
    .select()
    .from(musicTracks)
    .where(and(eq(musicTracks.id, Number(match[1])), eq(musicTracks.userId, session.user.id)))
    .limit(1);
  if (!track?.location || track.residency !== 'server') {
    return Response.json({ error: 'not server-resident' }, { status: 404 });
  }
  if (!(await Bun.file(track.location).exists())) {
    return Response.json({ error: 'missing' }, { status: 404 });
  }
  // Slice 19: ?quality=high|normal|low serves a cached AAC transcode
  // (offline download tiers); anything else streams the original.
  const quality = url.searchParams.get('quality');
  let file = Bun.file(track.location);
  if (quality && quality !== 'original' && isOfflineQuality(quality)) {
    try {
      file = Bun.file(await transcodeCacheFile(track.location, quality));
    } catch {
      return Response.json({ error: 'transcode failed' }, { status: 500 });
    }
  }
  const range = request.headers.get('range');
  const rangeMatch = range?.match(/bytes=(\d+)-(\d*)/);
  if (rangeMatch) {
    const start = Number(rangeMatch[1]);
    const end = rangeMatch[2] ? Number(rangeMatch[2]) : file.size - 1;
    return new Response(file.slice(start, end + 1), {
      status: 206,
      headers: {
        'content-range': `bytes ${start}-${end}/${file.size}`,
        'accept-ranges': 'bytes',
        'content-type': file.type || 'audio/mpeg',
      },
    });
  }
  return new Response(file, {
    headers: { 'accept-ranges': 'bytes', 'content-type': file.type || 'audio/mpeg' },
  });
}
