/**
 * Music slice 28: formats & codecs server procedures
 * (.agents/notes/plans/music-formats.md). Real ffprobe reads for
 * server-resident tracks, profile transcodes rendered once into
 * the shared transcode cache and served by the stream endpoint
 * (`?profile=`), CUE virtual-track plans, adaptive-quality
 * decisions. Every procedure auto-projects as an MCP tool.
 */
import { createHash } from 'node:crypto';
import { mkdir, rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { musicTracks } from '@dockflow/client/db/schema';
import { adaptiveProfile } from '@dockflow/client/lib/adaptive-profile';
import { channelLayout } from '@dockflow/client/lib/channel-layout';
import { classifyAudioFormat } from '@dockflow/client/lib/classify-audio-format';
import { AUDIO_FORMATS, TRANSCODE_PROFILES } from '@dockflow/client/lib/music-formats';
import { parseCueSheet } from '@dockflow/client/lib/music-formats-parse-cue-sheet';
import { normaliseChapters } from '@dockflow/client/lib/normalise-chapters';
import { qualityBadge } from '@dockflow/client/lib/quality-badge';
import { transcodePlan } from '@dockflow/client/lib/transcode-plan';
import { transcodeProfile } from '@dockflow/client/lib/transcode-profile';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { musicTracks } from './db/schema';
import { runCommand } from './music/run-command';
import { TRANSCODE_CACHE_DIR } from './music-offline';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

interface ProbeInfo {
  codec: string | null;
  container: string | null;
  bitrateKbps: number | null;
  sampleRateHz: number | null;
  channels: number | null;
  bitDepth: number | null;
  durationMs: number | null;
  chapters: ReturnType<typeof normaliseChapters>;
}

async function probeFormat(file: string): Promise<ProbeInfo | null> {
  const result = await runCommand(
    [
      process.env.DOCKFLOW_FFPROBE ?? 'ffprobe',
      '-v',
      'quiet',
      '-print_format',
      'json',
      '-show_format',
      '-show_streams',
      '-show_chapters',
      file,
    ],
    30_000,
  );
  if (result.code !== 0) return null;
  try {
    const parsed = JSON.parse(result.stdout) as {
      format?: { duration?: string; format_name?: string; bit_rate?: string };
      streams?: Array<{
        codec_type?: string;
        codec_name?: string;
        sample_rate?: string;
        channels?: number;
        bits_per_raw_sample?: string;
        bits_per_sample?: number;
        bit_rate?: string;
      }>;
      chapters?: unknown;
    };
    const stream = parsed.streams?.find((entry) => entry.codec_type === 'audio');
    const number = (value: string | number | undefined) => {
      const parsedNumber = Number(value);
      return Number.isFinite(parsedNumber) && parsedNumber > 0 ? parsedNumber : null;
    };
    const bitrate = number(stream?.bit_rate) ?? number(parsed.format?.bit_rate);
    return {
      codec: stream?.codec_name ?? null,
      container: parsed.format?.format_name ?? null,
      bitrateKbps: bitrate ? Math.round(bitrate / 1000) : null,
      sampleRateHz: number(stream?.sample_rate),
      channels: stream?.channels ?? null,
      bitDepth: number(stream?.bits_per_raw_sample) ?? number(stream?.bits_per_sample),
      durationMs: parsed.format?.duration
        ? Math.round(Number(parsed.format.duration) * 1000)
        : null,
      chapters: normaliseChapters(parsed.chapters),
    };
  } catch (error) {
    ignoreCaughtError(
      'number in music formats',
      error,
      'unparseable track metadata reads as absent',
    );
    return null;
  }
}

/** Cached profile transcode for a server-resident track; renders
 *  with ffmpeg on first request, then serves the file. */
export async function transcodeProfileFile(location: string, profileId: string): Promise<string> {
  const chosen = transcodeProfile(profileId);
  if (!chosen || chosen.codec === 'copy') return location;
  const info = await stat(location);
  const hash = createHash('sha256')
    .update(`${location}:${info.size}:${info.mtimeMs}:${profileId}`)
    .digest('hex')
    .slice(0, 32);
  await mkdir(TRANSCODE_CACHE_DIR, { recursive: true });
  const target = path.join(TRANSCODE_CACHE_DIR, `${hash}-${profileId}.${chosen.extension}`);
  if (await Bun.file(target).exists()) return target;
  const plan = transcodePlan(profileId, {});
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
      ...(plan?.ffmpegArgs ?? []),
      // Staging name hides the extension, so the muxer is explicit.
      '-f',
      chosen.codec === 'aac' ? 'mp4' : chosen.codec === 'libopus' ? 'opus' : 'mp3',
      ...(chosen.codec === 'aac' ? ['-movflags', '+faststart'] : []),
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

export const musicFormatProcedures = {
  /** Format catalogue with playback routes + transcode profiles. */
  formatCatalogue: protectedProcedure.query(() => ({
    formats: AUDIO_FORMATS,
    profiles: TRANSCODE_PROFILES,
  })),

  /** Codec/container/bitrate/sample-rate/channels/bit-depth,
   *  quality badge, chapters, and per-profile download URLs for an
   *  owned track. Server-resident files are ffprobed for real. */
  trackFormatInfo: protectedProcedure
    .input(z.object({ trackId: z.number().int() }))
    .query(async ({ ctx, input }) => {
      const db = requireDb();
      const [track] = await db
        .select()
        .from(musicTracks)
        .where(and(eq(musicTracks.id, input.trackId), eq(musicTracks.userId, ctx.session.user.id)))
        .limit(1);
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      const probe =
        track.residency === 'server' && track.location ? await probeFormat(track.location) : null;
      const format = classifyAudioFormat({
        format: track.format,
        fileName: track.location,
        codec: probe?.codec,
      });
      const badge = qualityBadge({
        formatId: format?.id,
        bitDepth: probe?.bitDepth,
        sampleRateHz: probe?.sampleRateHz,
        bitrateKbps: probe?.bitrateKbps,
      });
      const layout = channelLayout(probe?.channels);
      return {
        trackId: track.id,
        title: track.title,
        residency: track.residency,
        format,
        codec: probe?.codec ?? null,
        container: probe?.container ?? track.format,
        bitrateKbps: probe?.bitrateKbps ?? null,
        sampleRateHz: probe?.sampleRateHz ?? null,
        channels: probe?.channels ?? null,
        channelLabel: layout.label,
        downmixToStereo: layout.downmixToStereo,
        bitDepth: probe?.bitDepth ?? null,
        durationMs: probe?.durationMs ?? track.durationMs,
        sizeBytes: track.sizeBytes,
        badge,
        chapters: probe?.chapters ?? [],
        downloads:
          track.residency === 'server'
            ? TRANSCODE_PROFILES.map((entry) => {
                const plan = transcodePlan(entry.id, {
                  durationMs: probe?.durationMs ?? track.durationMs,
                  bitrateKbps: probe?.bitrateKbps,
                  lossless: format?.lossless,
                });
                return {
                  profileId: entry.id,
                  label: entry.label,
                  url: `/api/music/stream/${track.id}?profile=${entry.id}&download=1`,
                  estimatedBytes: plan?.estimatedBytes ?? null,
                  warning: plan?.warning ?? null,
                };
              })
            : [],
      };
    }),

  /** CUE sheet → virtual-track plan (album, file, track spans). */
  parseCueSheet: protectedProcedure
    .input(z.object({ text: z.string().max(200_000) }))
    .query(({ input }) => parseCueSheet(input.text)),

  /** Network-aware transcode profile decision. */
  adaptiveProfile: protectedProcedure
    .input(
      z.object({
        effectiveType: z.string().max(32).nullish(),
        saveData: z.boolean().nullish(),
        downlinkMbps: z.number().min(0).max(10_000).nullish(),
        preferred: z.string().max(32).nullish(),
      }),
    )
    .query(({ input }) => adaptiveProfile(input)),
};
