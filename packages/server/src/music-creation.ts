import { randomUUID } from 'node:crypto';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { musicPlaylists, musicTracks } from '@dockflow/client/db/schema';
import { clipFilterChain } from '@dockflow/client/lib/clip-filter-chain';
import { encoderArgs } from '@dockflow/client/lib/encoder-args';
import { exportFilenameStem } from '@dockflow/client/lib/export-filename-stem';
import { mixtapeCueSheet } from '@dockflow/client/lib/mixtape-cue-sheet';
import { mixtapeFfmetadata } from '@dockflow/client/lib/mixtape-ffmetadata';
import {
  EXPORT_FORMAT_SPECS,
  MUSIC_EXPORT_FORMATS,
  type MusicExportFormat,
} from '@dockflow/client/lib/music-creation';
import { planClip } from '@dockflow/client/lib/plan-clip';
import { planMixtape } from '@dockflow/client/lib/plan-mixtape';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music slice 13: DJ creation tools (.agents/notes/plans/music-app.md).
 * Server-side ffmpeg renders over owned, server-resident tracks:
 * trim/convert with fades + loudness normalisation, sample/ringtone
 * clips (optionally saved back to the library), and
 * playlist-to-mixtape export (single file, optional equal-power
 * crossfades, chapter markers + CUE sheet). Pure planning logic in
 * `packages/client/src/lib/music-creation.ts`; every procedure auto-projects as an
 * MCP tool. Exports return base64 (capped) for browser download and
 * are kept under data/music/exports/<userId>/.
 */

const EXPORTS_DIR = path.join(process.cwd(), 'data', 'music', 'exports');
const MAX_EXPORT_BYTES = 256 * 1024 * 1024;
const RENDER_TIMEOUT_MS = 600_000;

type TrackRow = typeof musicTracks.$inferSelect;

async function runFfmpeg(args: string[]): Promise<void> {
  const proc = Bun.spawn(['ffmpeg', '-hide_banner', '-loglevel', 'error', '-y', ...args], {
    stdout: 'pipe',
    stderr: 'pipe',
  });
  const timer = setTimeout(() => proc.kill(), RENDER_TIMEOUT_MS);
  const [stderr, code] = await Promise.all([new Response(proc.stderr).text(), proc.exited]);
  clearTimeout(timer);
  if (code !== 0) {
    throw new TRPCError({
      code: 'INTERNAL_SERVER_ERROR',
      message: `ffmpeg render failed: ${stderr.trim().slice(-400) || `exit ${code}`}`,
    });
  }
}

async function probeDurationSec(file: string, fallbackMs: number | null): Promise<number | null> {
  const proc = Bun.spawn(
    ['ffprobe', '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', file],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const [stdout, code] = await Promise.all([new Response(proc.stdout).text(), proc.exited]);
  const parsed = Number.parseFloat(stdout.trim());
  if (code === 0 && Number.isFinite(parsed) && parsed > 0) return parsed;
  return fallbackMs ? fallbackMs / 1000 : null;
}

async function ownedServerTrack(userId: string, trackId: number): Promise<TrackRow> {
  const db = requireDb();
  const [track] = await db
    .select()
    .from(musicTracks)
    .where(and(eq(musicTracks.id, trackId), eq(musicTracks.userId, userId)))
    .limit(1);
  if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
  if (track.residency !== 'server' || !track.location) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Creation tools need a server-resident track; import it to the server first',
    });
  }
  const info = await stat(track.location).catch((error: unknown) => {
    ignoreCaughtError(
      'owned server track in music creation',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  if (!info) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track file missing' });
  return track;
}

async function exportResult(file: string, filename: string, format: MusicExportFormat) {
  const info = await stat(file);
  if (info.size > MAX_EXPORT_BYTES) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Export exceeds the 256 MB download cap' });
  }
  const bytes = await Bun.file(file).arrayBuffer();
  return {
    filename,
    mimeType: EXPORT_FORMAT_SPECS[format].mimeType,
    sizeBytes: info.size,
    contentBase64: Buffer.from(bytes).toString('base64'),
  };
}

async function userExportDir(userId: string): Promise<string> {
  const dir = path.join(EXPORTS_DIR, userId.replace(/[^\w-]+/g, '_'));
  await mkdir(dir, { recursive: true });
  return dir;
}

const formatInput = z.enum(MUSIC_EXPORT_FORMATS).default('mp3');
const bitrateInput = z.number().int().min(32).max(512).nullable().default(null);

async function renderClip(
  userId: string,
  track: TrackRow,
  input: {
    kind: 'clip' | 'ringtone' | 'sample';
    startSec: number;
    endSec: number | null;
    fadeInSec: number;
    fadeOutSec: number;
    normalise: boolean;
    format: MusicExportFormat;
    bitrateKbps: number | null;
    saveToLibrary: boolean;
  },
) {
  const location = track.location as string;
  const trackDurationSec = await probeDurationSec(location, track.durationMs);
  const plan = planClip(input, trackDurationSec);
  const dir = await userExportDir(userId);
  const suffix =
    input.kind === 'ringtone' ? 'ringtone' : input.kind === 'sample' ? 'sample' : 'clip';
  const stem = exportFilenameStem(track.artist, track.title, suffix);
  const filename = `${stem}.${EXPORT_FORMAT_SPECS[input.format].extension}`;
  const file = path.join(dir, `${randomUUID()}-${filename}`);
  const filter = clipFilterChain(plan);
  await runFfmpeg([
    '-ss',
    String(plan.startSec),
    '-t',
    String(plan.durationSec),
    '-i',
    location,
    '-vn',
    ...(filter ? ['-af', filter] : []),
    '-metadata',
    `title=${track.title} (${suffix})`,
    '-metadata',
    `artist=${track.artist}`,
    ...encoderArgs(input.format, input.bitrateKbps),
    file,
  ]);
  let savedTrackId: number | null = null;
  if (input.saveToLibrary) {
    const info = await stat(file);
    const db = requireDb();
    const [saved] = await db
      .insert(musicTracks)
      .values({
        userId,
        title: `${track.title} (${suffix})`,
        artist: track.artist,
        album: track.album,
        albumArtist: track.albumArtist,
        composer: track.composer,
        genre: track.genre,
        year: track.year,
        durationMs: Math.round(plan.durationSec * 1000),
        artworkUrl: track.artworkUrl,
        residency: 'server',
        location: file,
        format: input.format,
        sizeBytes: info.size,
        source: 'creation',
      })
      .returning({ id: musicTracks.id });
    savedTrackId = saved?.id ?? null;
  }
  const result = await exportResult(file, filename, input.format);
  if (!input.saveToLibrary) await rm(file, { force: true });
  return { ...result, plan, savedTrackId };
}

export const musicCreationProcedures = {
  /** Trim a region to a clip / ringtone (≤40s) / sample (≤120s). */
  clipExport: protectedProcedure
    .input(
      z.object({
        trackId: z.number().int(),
        kind: z.enum(['clip', 'ringtone', 'sample']).default('clip'),
        startSec: z.number().min(0).max(86_400).default(0),
        endSec: z.number().min(0).max(86_400).nullable().default(null),
        fadeInSec: z.number().min(0).max(30).default(0),
        fadeOutSec: z.number().min(0).max(30).default(0),
        normalise: z.boolean().default(false),
        format: formatInput,
        bitrateKbps: bitrateInput,
        saveToLibrary: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const track = await ownedServerTrack(ctx.session.user.id, input.trackId);
      return renderClip(ctx.session.user.id, track, input);
    }),
  /** Whole-track convert: format/bitrate, optional fades + normalise. */
  convertTrack: protectedProcedure
    .input(
      z.object({
        trackId: z.number().int(),
        format: formatInput,
        bitrateKbps: bitrateInput,
        fadeInSec: z.number().min(0).max(30).default(0),
        fadeOutSec: z.number().min(0).max(30).default(0),
        normalise: z.boolean().default(false),
        saveToLibrary: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const track = await ownedServerTrack(ctx.session.user.id, input.trackId);
      return renderClip(ctx.session.user.id, track, {
        ...input,
        kind: 'clip',
        startSec: 0,
        endSec: null,
      });
    }),
  /** Playlist (or explicit track list) to one chaptered file + CUE. */
  mixtapeExport: protectedProcedure
    .input(
      z.object({
        playlistId: z.number().int().nullable().default(null),
        trackIds: z.array(z.number().int()).max(50).default([]),
        title: z.string().min(1).max(200).default('Mixtape'),
        format: z.enum(['mp3', 'm4a', 'flac', 'ogg', 'opus']).default('mp3'),
        bitrateKbps: bitrateInput,
        crossfadeSec: z.number().min(0).max(30).default(0),
        normalise: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const db = requireDb();
      let trackIds = input.trackIds;
      let title = input.title;
      if (input.playlistId !== null) {
        const [playlist] = await db
          .select()
          .from(musicPlaylists)
          .where(and(eq(musicPlaylists.id, input.playlistId), eq(musicPlaylists.userId, userId)))
          .limit(1);
        if (!playlist) throw new TRPCError({ code: 'NOT_FOUND', message: 'Playlist not found' });
        if (playlist.kind !== 'manual') {
          throw new TRPCError({
            code: 'BAD_REQUEST',
            message: 'Snapshot the smart playlist first, then export the snapshot',
          });
        }
        trackIds = (playlist.trackIds as number[]).slice(0, 50);
        if (input.title === 'Mixtape') title = playlist.name;
      }
      if (!trackIds.length)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'No tracks to export' });
      const rows = await db
        .select()
        .from(musicTracks)
        .where(and(eq(musicTracks.userId, userId), inArray(musicTracks.id, trackIds)));
      const byId = new Map(rows.map((row) => [row.id, row]));
      const ordered = trackIds
        .map((id) => byId.get(id))
        .filter((row): row is TrackRow => row !== undefined);
      const skipped = ordered
        .filter((row) => row.residency !== 'server' || !row.location)
        .map((row) => ({ id: row.id, title: row.title, reason: 'not server-resident' }));
      const usable = ordered.filter((row) => row.residency === 'server' && row.location);
      if (!usable.length) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'No server-resident tracks in this playlist',
        });
      }
      const durations = await Promise.all(
        usable.map((row) => probeDurationSec(row.location as string, row.durationMs)),
      );
      const plan = planMixtape(
        usable.map((row, index) => ({
          title: row.title,
          artist: row.artist,
          durationSec: durations[index] ?? 0,
        })),
        { crossfadeSec: input.crossfadeSec, normalise: input.normalise },
      );
      const dir = await userExportDir(userId);
      const stem = exportFilenameStem('', title, 'mixtape');
      const filename = `${stem}.${EXPORT_FORMAT_SPECS[input.format].extension}`;
      const file = path.join(dir, `${randomUUID()}-${filename}`);
      const metadataFile = path.join(dir, `${randomUUID()}.ffmetadata`);
      await writeFile(metadataFile, mixtapeFfmetadata(plan, title));
      try {
        await runFfmpeg([
          ...usable.flatMap((row) => ['-i', row.location as string]),
          '-i',
          metadataFile,
          '-filter_complex',
          plan.filterComplex,
          '-map',
          '[out]',
          '-map_metadata',
          String(usable.length),
          '-metadata',
          `title=${title}`,
          ...encoderArgs(input.format, input.bitrateKbps),
          file,
        ]);
      } finally {
        await rm(metadataFile, { force: true });
      }
      const result = await exportResult(file, filename, input.format);
      await rm(file, { force: true });
      return {
        ...result,
        title,
        chapters: plan.chapters,
        totalSec: plan.totalSec,
        crossfadeSec: plan.crossfadeSec,
        chaptersEmbedded: EXPORT_FORMAT_SPECS[input.format].chapters,
        cueSheet: mixtapeCueSheet(plan, title, filename),
        skipped,
      };
    }),
};
