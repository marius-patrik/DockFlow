import { musicTracks } from '@dockflow/client/db/schema';
import { analyzePcm } from '@dockflow/client/lib/analyze-pcm';
import type { LoudnessResult, TrackAnalysis } from '@dockflow/client/lib/music-analysis';
import { parseLoudnormJson } from '@dockflow/client/lib/parse-loudnorm-json';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { and, desc, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { protectedProcedure } from './procedure';
import { requireDb } from './require-db';

/**
 * Music slice 11: server audio analysis (.agents/notes/plans/music-app.md).
 * Loudness (ffmpeg loudnorm: integrated LUFS + true peak), BPM, musical
 * key + Camelot, energy/danceability/valence estimation, and
 * silence/segment detection over server-resident tracks. Results are
 * stored on the track (filterable columns + full JSON) and feed smart
 * playlists. Library analysis runs as a per-account queue with
 * progress/pause/cancel. Every procedure auto-projects as an MCP tool.
 */

const SAMPLE_RATE = 22_050;
const MAX_PCM_BYTES = 48 * 1024 * 1024; // ~18 min mono s16 at 22.05 kHz
const FFMPEG = () => process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';

async function decodePcm(file: string): Promise<Float32Array> {
  const proc = Bun.spawn(
    [
      FFMPEG(),
      '-v',
      'error',
      '-i',
      file,
      '-map',
      '0:a:0',
      '-ac',
      '1',
      '-ar',
      String(SAMPLE_RATE),
      '-f',
      's16le',
      '-',
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const timer = setTimeout(() => proc.kill(), 120_000);
  try {
    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = proc.stdout.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_PCM_BYTES) {
        proc.kill();
        throw new Error('Track too long for analysis');
      }
      chunks.push(value);
    }
    if ((await proc.exited) !== 0) throw new Error('ffmpeg could not decode this track');
    const bytes = new Uint8Array(total - (total % 2));
    let offset = 0;
    for (const chunk of chunks) {
      const take = Math.min(chunk.byteLength, bytes.byteLength - offset);
      if (take <= 0) break;
      bytes.set(chunk.subarray(0, take), offset);
      offset += take;
    }
    const int16 = new Int16Array(bytes.buffer, 0, bytes.byteLength / 2);
    const samples = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) samples[i] = (int16[i] ?? 0) / 32768;
    return samples;
  } finally {
    clearTimeout(timer);
  }
}

async function measureLoudness(file: string): Promise<LoudnessResult | null> {
  const proc = Bun.spawn(
    [
      FFMPEG(),
      '-hide_banner',
      '-i',
      file,
      '-map',
      '0:a:0',
      '-af',
      'loudnorm=print_format=json',
      '-f',
      'null',
      '-',
    ],
    { stdout: 'pipe', stderr: 'pipe' },
  );
  const timer = setTimeout(() => proc.kill(), 180_000);
  try {
    const stderr = await new Response(proc.stderr).text();
    await proc.exited;
    return parseLoudnormJson(stderr);
  } catch (error) {
    ignoreCaughtError(
      'timer in music analysis',
      error,
      'best-effort teardown; the primary outcome is already decided',
    );
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export interface StoredAnalysis extends TrackAnalysis {
  loudness: LoudnessResult | null;
  analyzedAt: string;
}

async function analyzeTrackRow(
  userId: string,
  track: typeof musicTracks.$inferSelect,
): Promise<StoredAnalysis> {
  if (track.residency !== 'server' || !track.location)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'Only server-resident tracks can be analysed',
    });
  const [samples, loudness] = await Promise.all([
    decodePcm(track.location),
    measureLoudness(track.location),
  ]);
  const result: StoredAnalysis = {
    ...analyzePcm(samples, SAMPLE_RATE),
    loudness,
    analyzedAt: new Date().toISOString(),
  };
  const db = requireDb();
  await db
    .update(musicTracks)
    .set({
      bpm: result.bpm ? Math.round(result.bpm) : track.bpm,
      musicalKey: result.key
        ? `${result.key} ${result.mode === 'minor' ? 'minor' : 'major'}`
        : track.musicalKey,
      loudnessLufs: loudness?.integratedLufs ?? null,
      truePeakDb: loudness?.truePeakDb ?? null,
      energy: result.energy,
      danceability: result.danceability,
      valence: result.valence,
      analysis: result,
      analyzedAt: new Date(result.analyzedAt),
    })
    .where(and(eq(musicTracks.id, track.id), eq(musicTracks.userId, userId)));
  return result;
}

interface AnalysisJob {
  total: number;
  done: number;
  failed: number;
  skipped: number;
  currentTitle: string | null;
  state: 'running' | 'paused' | 'cancelled' | 'finished';
  startedAt: string;
  finishedAt: string | null;
  errors: string[];
}

const jobs = new Map<string, AnalysisJob>();

async function runAnalysisQueue(userId: string, trackIds: number[], job: AnalysisJob) {
  const db = requireDb();
  for (const trackId of trackIds) {
    while (job.state === 'paused') await Bun.sleep(500);
    if (job.state === 'cancelled') break;
    const [track] = await db
      .select()
      .from(musicTracks)
      .where(and(eq(musicTracks.id, trackId), eq(musicTracks.userId, userId)))
      .limit(1);
    if (!track || track.residency !== 'server' || !track.location) {
      job.skipped++;
      job.done++;
      continue;
    }
    job.currentTitle = track.title;
    try {
      await analyzeTrackRow(userId, track);
    } catch (error) {
      job.failed++;
      if (job.errors.length < 10)
        job.errors.push(`${track.title}: ${error instanceof Error ? error.message : 'failed'}`);
    }
    job.done++;
  }
  job.currentTitle = null;
  if (job.state !== 'cancelled') job.state = 'finished';
  job.finishedAt = new Date().toISOString();
}

export const musicAnalysisProcedures = {
  analyzeTrack: protectedProcedure
    .input(z.object({ trackId: z.number().int() }))
    .mutation(async ({ ctx, input }) => {
      const db = requireDb();
      const [track] = await db
        .select()
        .from(musicTracks)
        .where(and(eq(musicTracks.id, input.trackId), eq(musicTracks.userId, ctx.session.user.id)))
        .limit(1);
      if (!track) throw new TRPCError({ code: 'NOT_FOUND', message: 'Track not found' });
      return analyzeTrackRow(ctx.session.user.id, track);
    }),
  analyzeLibrary: protectedProcedure
    .input(
      z.object({
        onlyMissing: z.boolean().default(true),
        limit: z.number().int().min(1).max(2000).default(500),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const userId = ctx.session.user.id;
      const existing = jobs.get(userId);
      if (existing && (existing.state === 'running' || existing.state === 'paused'))
        return existing;
      const db = requireDb();
      const rows = await db
        .select({ id: musicTracks.id })
        .from(musicTracks)
        .where(
          input.onlyMissing
            ? and(
                eq(musicTracks.userId, userId),
                eq(musicTracks.residency, 'server'),
                isNull(musicTracks.analyzedAt),
              )
            : and(eq(musicTracks.userId, userId), eq(musicTracks.residency, 'server')),
        )
        .orderBy(desc(musicTracks.createdAt), desc(musicTracks.id))
        .limit(input.limit);
      const job: AnalysisJob = {
        total: rows.length,
        done: 0,
        failed: 0,
        skipped: 0,
        currentTitle: null,
        state: rows.length ? 'running' : 'finished',
        startedAt: new Date().toISOString(),
        finishedAt: rows.length ? null : new Date().toISOString(),
        errors: [],
      };
      jobs.set(userId, job);
      if (rows.length)
        void runAnalysisQueue(
          userId,
          rows.map((row) => row.id),
          job,
        );
      return job;
    }),
  analysisQueue: protectedProcedure.query(({ ctx }) => jobs.get(ctx.session.user.id) ?? null),
  analysisQueueControl: protectedProcedure
    .input(z.object({ action: z.enum(['pause', 'resume', 'cancel']) }))
    .mutation(({ ctx, input }) => {
      const job = jobs.get(ctx.session.user.id);
      if (!job) return null;
      if (input.action === 'pause' && job.state === 'running') job.state = 'paused';
      if (input.action === 'resume' && job.state === 'paused') job.state = 'running';
      if (input.action === 'cancel' && (job.state === 'running' || job.state === 'paused'))
        job.state = 'cancelled';
      return job;
    }),
  analysisOverview: protectedProcedure.query(async ({ ctx }) => {
    const db = requireDb();
    const rows = await db
      .select()
      .from(musicTracks)
      .where(eq(musicTracks.userId, ctx.session.user.id))
      .limit(2000);
    const analysed = rows.filter((row) => row.analyzedAt);
    const average = (values: (number | null)[]) => {
      const present = values.filter((value): value is number => value !== null);
      return present.length
        ? Math.round((present.reduce((a, b) => a + b, 0) / present.length) * 100) / 100
        : null;
    };
    const camelotCounts = new Map<string, number>();
    for (const row of analysed) {
      const camelot = (row.analysis as StoredAnalysis | null)?.camelot;
      if (camelot) camelotCounts.set(camelot, (camelotCounts.get(camelot) ?? 0) + 1);
    }
    const brief = (row: (typeof rows)[number]) => ({
      id: row.id,
      title: row.title,
      artist: row.artist,
      bpm: row.bpm,
      musicalKey: row.musicalKey,
      camelot: (row.analysis as StoredAnalysis | null)?.camelot ?? null,
      loudnessLufs: row.loudnessLufs,
      energy: row.energy,
      danceability: row.danceability,
      valence: row.valence,
    });
    return {
      totalTracks: rows.length,
      serverTracks: rows.filter((row) => row.residency === 'server').length,
      analysedTracks: analysed.length,
      averageBpm: average(analysed.map((row) => row.bpm)),
      averageLoudnessLufs: average(analysed.map((row) => row.loudnessLufs)),
      averageEnergy: average(analysed.map((row) => row.energy)),
      averageDanceability: average(analysed.map((row) => row.danceability)),
      averageValence: average(analysed.map((row) => row.valence)),
      camelot: [...camelotCounts.entries()]
        .map(([code, count]) => ({ code, count }))
        .sort((a, b) => b.count - a.count),
      mostEnergetic: [...analysed]
        .sort((a, b) => (b.energy ?? 0) - (a.energy ?? 0))
        .slice(0, 10)
        .map(brief),
      loudest: [...analysed]
        .filter((row) => row.loudnessLufs !== null)
        .sort((a, b) => (b.loudnessLufs ?? -99) - (a.loudnessLufs ?? -99))
        .slice(0, 10)
        .map(brief),
      quietest: [...analysed]
        .filter((row) => row.loudnessLufs !== null)
        .sort((a, b) => (a.loudnessLufs ?? 99) - (b.loudnessLufs ?? 99))
        .slice(0, 10)
        .map(brief),
    };
  }),
};
