import { mkdir, readdir, rm, stat } from 'node:fs/promises';
import path from 'node:path';
import { videoLibraryItems } from '@dockflow/client/db/schema';
import { buildClipArgs } from '@dockflow/client/lib/build-clip-args';
import { detectSkipSegments } from '@dockflow/client/lib/detect-skip-segments';
import { dialogueEnhanceFilter } from '@dockflow/client/lib/dialogue-enhance-filter';
import { formatTranscript } from '@dockflow/client/lib/format-transcript';
import { loudnessGainDb } from '@dockflow/client/lib/loudness-gain-db';
import { parseCues } from '@dockflow/client/lib/parse-cues';
import { parseLoudnorm } from '@dockflow/client/lib/parse-loudnorm';
import { parseSceneTimestamps } from '@dockflow/client/lib/parse-scene-timestamps';
import { planPrune } from '@dockflow/client/lib/plan-prune';
import { playbackAnalytics } from '@dockflow/client/lib/playback-analytics';
import { sceneChapters } from '@dockflow/client/lib/scene-chapters';
import { searchTranscript } from '@dockflow/client/lib/search-transcript';
import { validateClip } from '@dockflow/client/lib/validate-clip';
import type { StorageEntry } from '@dockflow/client/lib/video-more';
import { findDuplicates } from '@dockflow/client/lib/video-more-find-duplicates';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { hostProcedure } from './procedure';
import { requireDb } from './require-db';
import { resolveWorkspacePath } from './resolve-workspace-path';

/**
 * Video slice 7 (.agents/notes/plans/video-player.md §9.7, parity §32): the
 * "and more" set — transcript + spoken-word search from text subtitle
 * tracks (AI speech-to-text stays a stated future: no model ships in
 * the stack yet, and inventing one would be a dependency decision),
 * dual-subtitle cue data, scene-detection chapter index, skip
 * intro/credits, EBU R128 loudness scan + dialogue enhancement filter,
 * clip/GIF/WebP export with caption, storage manager with cache-only
 * pruning, duplicate/quality-upgrade detection and private playback
 * analytics. Host-gated; every procedure auto-projects as an MCP tool.
 */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const FFPROBE = process.env.DOCKFLOW_FFPROBE ?? 'ffprobe';
const CACHE_DIR = path.join(process.cwd(), 'data', 'video-cache');
const OUTPUT_DIR = path.join(process.cwd(), 'video-output');
const MAX_CUES = 20000;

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

async function guarded(input: string): Promise<{ abs: string; rel: string }> {
  const resolved = resolveWorkspacePath(input);
  await assertWorkspacePathAllowed(resolved.abs);
  return resolved;
}

interface ProbeStream {
  index: number;
  codec_type?: string;
  codec_name?: string;
  channels?: number | undefined;
  tags?: Record<string, string>;
}

async function probeStreams(abs: string): Promise<{ streams: ProbeStream[]; durationSec: number }> {
  const result = await run(
    [
      FFPROBE,
      '-v',
      'error',
      '-show_entries',
      'stream=index,codec_type,codec_name,channels:stream_tags=language,title:format=duration',
      '-of',
      'json',
      abs,
    ],
    30_000,
  );
  if (result.code !== 0)
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'ffprobe could not read that file' });
  const parsed = JSON.parse(result.stdout) as {
    streams?: ProbeStream[];
    format?: { duration?: string };
  };
  return {
    streams: parsed.streams ?? [],
    durationSec: Number(parsed.format?.duration ?? 0) || 0,
  };
}

const BITMAP_SUBS = new Set(['hdmv_pgs_subtitle', 'dvd_subtitle', 'dvb_subtitle', 'xsub']);

async function extractCues(abs: string, streamIndex: number) {
  const result = await run(
    [
      FFMPEG,
      '-hide_banner',
      '-v',
      'error',
      '-i',
      abs,
      '-map',
      `0:${streamIndex}`,
      '-f',
      'webvtt',
      '-',
    ],
    120_000,
  );
  if (result.code !== 0)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Subtitle extraction failed: ${result.stderr.slice(0, 200)}`,
    });
  return parseCues(result.stdout).slice(0, MAX_CUES);
}

async function walkStorage(
  dir: string,
  kind: StorageEntry['kind'],
  prefix: string,
  out: StorageEntry[],
): Promise<void> {
  const items = await readdir(dir, { withFileTypes: true }).catch((error: unknown) => {
    ignoreCaughtError(
      'walk storage in video more',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [];
  });
  for (const item of items) {
    if (out.length >= 5000) return;
    const full = path.join(dir, item.name);
    const rel = `${prefix}/${item.name}`;
    if (item.isDirectory()) await walkStorage(full, kind, rel, out);
    else if (item.isFile()) {
      const info = await stat(full).catch((error: unknown) => {
        ignoreCaughtError(
          'items in video more',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      if (info) out.push({ path: rel, sizeBytes: info.size, modifiedMs: info.mtimeMs, kind });
    }
  }
}

async function storageEntries(): Promise<StorageEntry[]> {
  const entries: StorageEntry[] = [];
  await walkStorage(CACHE_DIR, 'cache', 'data/video-cache', entries);
  await walkStorage(OUTPUT_DIR, 'output', 'video-output', entries);
  return entries;
}

export const videoMoreProcedures = {
  /** Transcript from a text subtitle track (or the first one). */
  transcript: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        streamIndex: z.number().int().min(0).nullable().default(null),
        query: z.string().max(256).default(''),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs } = await guarded(input.path);
      const { streams } = await probeStreams(abs);
      const textSubs = streams.filter(
        (s) => s.codec_type === 'subtitle' && !BITMAP_SUBS.has(s.codec_name ?? ''),
      );
      const chosen = textSubs.find((s) => s.index === input.streamIndex) ?? textSubs[0] ?? null;
      if (!chosen)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message:
            'No text subtitle track to transcribe from. Bitmap subtitles and AI speech-to-text are not available yet.',
        });
      const cues = await extractCues(abs, chosen.index);
      return {
        streamIndex: chosen.index,
        language: chosen.tags?.language ?? null,
        cueCount: cues.length,
        cues: cues.slice(0, 2000),
        hits: input.query ? searchTranscript(cues, input.query) : [],
        text: formatTranscript(cues, true),
        tracks: textSubs.map((s) => ({
          index: s.index,
          language: s.tags?.language ?? null,
          title: s.tags?.title ?? null,
        })),
      };
    }),

  /** Dual subtitles: cue lists for two tracks, paired client-side by time. */
  dualSubtitles: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        primaryIndex: z.number().int().min(0),
        secondaryIndex: z.number().int().min(0),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs } = await guarded(input.path);
      const [primary, secondary] = await Promise.all([
        extractCues(abs, input.primaryIndex),
        extractCues(abs, input.secondaryIndex),
      ]);
      return { primary: primary.slice(0, 2000), secondary: secondary.slice(0, 2000) };
    }),

  /** Scene-detection chapter index + skip intro/credits segments. */
  sceneChapters: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        threshold: z.number().min(0.1).max(0.9).default(0.4),
        minGapSec: z.number().min(5).max(300).default(20),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs } = await guarded(input.path);
      const { durationSec } = await probeStreams(abs);
      const result = await run(
        [
          FFMPEG,
          '-hide_banner',
          '-i',
          abs,
          '-filter:v',
          `select='gt(scene,${input.threshold})',showinfo`,
          '-f',
          'null',
          '-',
        ],
        600_000,
      );
      const chapters = sceneChapters(
        parseSceneTimestamps(result.stderr),
        durationSec,
        input.minGapSec,
      );
      return { chapters, durationSec, skip: detectSkipSegments(chapters, durationSec) };
    }),

  skipSegments: hostProcedure
    .input(
      z.object({
        chapters: z
          .array(
            z.object({
              startSec: z.number().min(0),
              endSec: z.number().min(0),
              title: z.string().max(256).nullable(),
            }),
          )
          .max(500),
        durationSec: z.number().min(0),
      }),
    )
    .query(({ input }) => detectSkipSegments(input.chapters, input.durationSec)),

  /** EBU R128 loudness scan (ffmpeg loudnorm analysis pass). */
  loudnessScan: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ input }) => {
      const { abs } = await guarded(input.path);
      const result = await run(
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
      const loudness = parseLoudnorm(result.stderr);
      if (!loudness)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'No audio stream to measure, or loudnorm analysis failed',
        });
      return {
        ...loudness,
        gainDb: {
          broadcast: loudnessGainDb(loudness, 'broadcast'),
          streaming: loudnessGainDb(loudness, 'streaming'),
          podcast: loudnessGainDb(loudness, 'podcast'),
        },
      };
    }),

  dialogueFilter: hostProcedure
    .input(z.object({ path: z.string().min(1).max(1024) }))
    .mutation(async ({ input }) => {
      const { abs } = await guarded(input.path);
      const { streams } = await probeStreams(abs);
      const audio = streams.find((s) => s.codec_type === 'audio');
      return {
        channels: audio?.channels ?? null,
        filter: dialogueEnhanceFilter(audio?.channels ?? null),
      };
    }),

  /** Clip export: GIF/WebP/MP4 with optional caption, into video-output/clips. */
  clipExport: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        startSec: z.number().min(0),
        endSec: z.number().min(0),
        format: z.enum(['gif', 'webp', 'mp4']).default('gif'),
        width: z.number().int().min(160).max(1920).default(480),
        fps: z.number().int().min(1).max(30).default(12),
        caption: z.string().max(120).nullable().default(null),
      }),
    )
    .mutation(async ({ input }) => {
      const problem = validateClip(input);
      if (problem) throw new TRPCError({ code: 'BAD_REQUEST', message: problem });
      const { abs, rel } = await guarded(input.path);
      const dir = path.join(OUTPUT_DIR, 'clips');
      await mkdir(dir, { recursive: true });
      const base = path
        .basename(rel)
        .replace(/\.[^.]+$/, '')
        .replace(/[^\w-]+/g, '_');
      const name = `${base}-${Math.round(input.startSec)}s-${Math.round(input.endSec)}s.${input.format}`;
      const output = path.join(dir, name);
      const result = await run([FFMPEG, ...buildClipArgs(abs, output, input)], 300_000);
      if (result.code !== 0)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: `Clip export failed: ${result.stderr.slice(-300)}`,
        });
      const info = await stat(output);
      return { path: `video-output/clips/${name}`, sizeBytes: info.size, format: input.format };
    }),

  storageUsage: hostProcedure.query(async () => {
    const entries = await storageEntries();
    const byKind = (kind: StorageEntry['kind']) =>
      entries.filter((e) => e.kind === kind).reduce((sum, e) => sum + e.sizeBytes, 0);
    return {
      cacheBytes: byKind('cache'),
      outputBytes: byKind('output'),
      totalBytes: byKind('cache') + byKind('output'),
      files: entries.length,
      largest: [...entries].sort((a, b) => b.sizeBytes - a.sizeBytes).slice(0, 20),
    };
  }),

  /** Prune oldest cache files until usage fits budget. Outputs never touched. */
  storagePrune: hostProcedure
    .input(
      z.object({
        budgetBytes: z.number().int().min(0),
        dryRun: z.boolean().default(true),
      }),
    )
    .mutation(async ({ input }) => {
      const entries = await storageEntries();
      const plan = planPrune(entries, input.budgetBytes);
      if (!input.dryRun) {
        for (const entry of plan.delete) {
          // Only paths this walk produced under the cache dir are removed.
          if (!entry.path.startsWith('data/video-cache/')) continue;
          await rm(path.join(process.cwd(), entry.path), { force: true });
        }
      }
      return {
        dryRun: input.dryRun,
        deleteCount: plan.delete.length,
        freedBytes: plan.freedBytes,
        remainingBytes: plan.remainingBytes,
        paths: plan.delete.slice(0, 50).map((e) => e.path),
      };
    }),

  duplicates: hostProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const items = await db
      .select()
      .from(videoLibraryItems)
      .where(eq(videoLibraryItems.userId, ctx.session.user.id));
    return findDuplicates(
      items
        .filter((item) => !item.missing)
        .map((item) => ({
          path: item.path,
          title: item.title,
          durationSec: item.durationSec,
          sizeBytes: item.sizeBytes ?? 0,
          height: item.height,
        })),
    );
  }),

  analytics: hostProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const items = await db
      .select()
      .from(videoLibraryItems)
      .where(eq(videoLibraryItems.userId, ctx.session.user.id));
    return playbackAnalytics(
      items.map((item) => ({
        title: item.title,
        durationSec: item.durationSec,
        positionSec: item.positionSec,
        playCount: item.playCount,
        watched: item.watched,
      })),
    );
  }),
};
