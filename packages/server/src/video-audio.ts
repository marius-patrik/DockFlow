import { randomUUID } from 'node:crypto';
import { rename, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { parseLoudnorm } from '@dockflow/client/lib/parse-loudnorm';
import { parseReplayGain } from '@dockflow/client/lib/parse-replay-gain';
import { replayGainTagsFor } from '@dockflow/client/lib/replay-gain-tags-for';
import {
  AUDIO_STAGE_LABELS,
  AUDIO_STAGES,
  COMPRESSOR_PRESETS,
  DEFAULT_AUDIO_EFFECTS,
  EQ_BAND_FREQUENCIES,
  EQ_PRESETS,
  NORMALIZE_TARGETS,
  REPLAYGAIN_REFERENCE_LUFS,
  RESAMPLE_QUALITIES,
  RESAMPLE_RATES,
  SPATIAL_MODES,
} from '@dockflow/client/lib/video-audio';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { hostProcedure, protectedProcedure } from './procedure';
import { resolveWorkspacePath } from './resolve-workspace-path';

/**
 * Video slice 12 server audio procedures (parity §10): the catalogue
 * agents/UI read, and ReplayGain library scanning — EBU R128 loudnorm
 * measurement per file with optional tag write-back (stream-copy
 * remux to a temp file in the same folder, then rename over the
 * original; per-file errors are reported, never silent). The filter
 * chain itself rides the open options in video.ts. Auto-MCP.
 */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';

async function run(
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

async function guarded(relPath: string): Promise<{ abs: string; rel: string }> {
  const resolved = resolveWorkspacePath(relPath);
  await assertWorkspacePathAllowed(resolved.abs, { forbidInternalDirs: true });
  const info = await stat(resolved.abs).catch((error: unknown) => {
    ignoreCaughtError(
      'guarded in video audio',
      error,
      'best-effort teardown; the primary outcome is already decided',
    );
    return null;
  });
  if (!info?.isFile())
    throw new TRPCError({ code: 'NOT_FOUND', message: `Not a file: ${relPath}` });
  return resolved;
}

async function formatTags(abs: string): Promise<Record<string, string>> {
  const result = await run(
    [FFPROBE, '-v', 'quiet', '-print_format', 'json', '-show_format', abs],
    30_000,
  );
  if (result.code !== 0) return {};
  try {
    const parsed = JSON.parse(result.stdout) as { format?: { tags?: Record<string, string> } };
    return parsed.format?.tags ?? {};
  } catch (error) {
    ignoreCaughtError(
      'format tags in video audio',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return {};
  }
}

export interface ReplayGainScanResult {
  path: string;
  integratedLufs: number | null;
  truePeakDbtp: number | null;
  gainDb: number | null;
  peak: number | null;
  existingGainDb: number | null;
  written: boolean;
  error: string | null;
}

/** Measure one file and optionally write its ReplayGain tags. */
export async function scanReplayGainFile(
  abs: string,
  rel: string,
  write: boolean,
  albumTags: Record<string, string> | null,
): Promise<ReplayGainScanResult> {
  const base: ReplayGainScanResult = {
    path: rel,
    integratedLufs: null,
    truePeakDbtp: null,
    gainDb: null,
    peak: null,
    existingGainDb: parseReplayGain(await formatTags(abs)).trackGainDb,
    written: false,
    error: null,
  };
  const measured = await run(
    [
      FFMPEG,
      '-hide_banner',
      '-i',
      abs,
      '-vn',
      '-af',
      'loudnorm=print_format=json',
      '-f',
      'null',
      '-',
    ],
    600_000,
  );
  const loudness = parseLoudnorm(measured.stderr);
  if (!loudness) return { ...base, error: 'No audio stream to measure, or loudnorm failed' };
  const tags = {
    ...replayGainTagsFor(loudness.integratedLufs, loudness.truePeakDbtp),
    ...albumTags,
  };
  const result: ReplayGainScanResult = {
    ...base,
    integratedLufs: loudness.integratedLufs,
    truePeakDbtp: loudness.truePeakDbtp,
    gainDb: Math.round((REPLAYGAIN_REFERENCE_LUFS - loudness.integratedLufs) * 100) / 100,
    peak: Number(tags.REPLAYGAIN_TRACK_PEAK),
  };
  if (!write) return result;
  const ext = path.extname(abs);
  const temp = path.join(path.dirname(abs), `.dockflow-rg-${randomUUID()}${ext}`);
  try {
    const metadata = Object.entries(tags).flatMap(([key, value]) => [
      '-metadata',
      `${key}=${value}`,
    ]);
    const remux = await run(
      [
        FFMPEG,
        '-hide_banner',
        '-v',
        'error',
        '-y',
        '-i',
        abs,
        '-map',
        '0',
        '-c',
        'copy',
        ...metadata,
        temp,
      ],
      600_000,
    );
    if (remux.code !== 0)
      return { ...result, error: `Tag write failed: ${remux.stderr.slice(0, 300)}` };
    await rename(temp, abs);
    return { ...result, written: true };
  } catch (cause) {
    await rm(temp, { force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'metadata in video audio',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
    return { ...result, error: cause instanceof Error ? cause.message : String(cause) };
  }
}

export const videoAudioProcedures = {
  audioCatalogue: protectedProcedure.query(() => ({
    stages: AUDIO_STAGES.map((id) => ({ id, label: AUDIO_STAGE_LABELS[id] })),
    eqBandFrequencies: EQ_BAND_FREQUENCIES,
    eqPresets: EQ_PRESETS,
    compressorPresets: COMPRESSOR_PRESETS,
    spatialModes: SPATIAL_MODES,
    normalizeTargets: NORMALIZE_TARGETS,
    resampleRates: RESAMPLE_RATES,
    resampleQualities: RESAMPLE_QUALITIES,
    defaultAudioEffects: DEFAULT_AUDIO_EFFECTS,
    chain: 'server ffmpeg -af chain in stage order; reopening the session applies it',
    outputDevice: 'client setSinkId where the browser supports it; Tauri native later',
    visualisation: 'client WebAudio analyser (same-origin sources only)',
  })),

  replayGainScan: hostProcedure
    .input(
      z.object({
        paths: z.array(z.string().min(1).max(1024)).min(1).max(25),
        write: z.boolean().default(false),
      }),
    )
    .mutation(async ({ input }) => {
      // First pass measures (album gain needs every track), second
      // pass writes track + album tags when requested.
      const measured: ReplayGainScanResult[] = [];
      const resolved: Array<{ abs: string; rel: string }> = [];
      for (const relPath of input.paths) {
        const file = await guarded(relPath);
        resolved.push(file);
        measured.push(await scanReplayGainFile(file.abs, file.rel, false, null));
      }
      const ok = measured.filter((r) => r.integratedLufs !== null);
      let albumTags: Record<string, string> | null = null;
      if (ok.length > 1) {
        const powerMean =
          ok.reduce((sum, r) => sum + 10 ** ((r.integratedLufs ?? 0) / 10), 0) / ok.length;
        const albumLufs = 10 * Math.log10(powerMean);
        const albumGain = REPLAYGAIN_REFERENCE_LUFS - albumLufs;
        const albumPeak = Math.max(...ok.map((r) => r.peak ?? 0));
        albumTags = {
          REPLAYGAIN_ALBUM_GAIN: `${albumGain >= 0 ? '+' : ''}${albumGain.toFixed(2)} dB`,
          REPLAYGAIN_ALBUM_PEAK: albumPeak.toFixed(6),
        };
      }
      if (!input.write) return { results: measured, albumTags };
      const results: ReplayGainScanResult[] = [];
      for (const [index, file] of resolved.entries()) {
        const prior = measured[index]!;
        if (prior.error || prior.integratedLufs === null) {
          results.push(prior);
          continue;
        }
        // Reuse the measurement: write tags derived from it directly.
        const tags = {
          ...replayGainTagsFor(prior.integratedLufs, prior.truePeakDbtp ?? 0),
          ...albumTags,
        };
        const ext = path.extname(file.abs);
        const temp = path.join(path.dirname(file.abs), `.dockflow-rg-${randomUUID()}${ext}`);
        const metadata = Object.entries(tags).flatMap(([key, value]) => [
          '-metadata',
          `${key}=${value}`,
        ]);
        const remux = await run(
          [
            FFMPEG,
            '-hide_banner',
            '-v',
            'error',
            '-y',
            '-i',
            file.abs,
            '-map',
            '0',
            '-c',
            'copy',
            ...metadata,
            temp,
          ],
          600_000,
        );
        if (remux.code !== 0) {
          await rm(temp, { force: true }).catch((error: unknown) => {
            ignoreCaughtError(
              'replay gain scan in video audio',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
          });
          results.push({ ...prior, error: `Tag write failed: ${remux.stderr.slice(0, 300)}` });
        } else {
          await rename(temp, file.abs);
          results.push({ ...prior, written: true });
        }
      }
      return { results, albumTags };
    }),
};
