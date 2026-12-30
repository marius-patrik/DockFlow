import { randomUUID } from 'node:crypto';
import { mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { clampBehindLive } from '@dockflow/client/lib/clamp-behind-live';
import { concatListContent } from '@dockflow/client/lib/concat-list-content';
import { describeTimeshiftBuffer } from '@dockflow/client/lib/describe-timeshift-buffer';
import { normalizeTimeshiftConfig } from '@dockflow/client/lib/normalize-timeshift-config';
import { recordingFileStem } from '@dockflow/client/lib/recording-file-stem';
import { timeshiftBufferStats } from '@dockflow/client/lib/timeshift-buffer-stats';
import { timeshiftExportSegments } from '@dockflow/client/lib/timeshift-export-segments';
import { timeshiftSegmentWrap } from '@dockflow/client/lib/timeshift-segment-wrap';
import { validateCustomProfile } from '@dockflow/client/lib/validate-custom-profile';
import type { TimeshiftConfig, TimeshiftSegment } from '@dockflow/client/lib/video-recording';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from './assert-workspace-path-allowed';
import { hostProcedure } from './procedure';
import { resolveWorkspacePath } from './resolve-workspace-path';

/** Video slice 18: timeshift buffer for live streams (§19) plus
 * recording-pattern / custom-profile validation surfaces. A rolling
 * MPEG-TS segment ring on disk (segment_wrap) lets the viewer pause
 * and rewind behind the live edge and export the buffered range
 * stream-copy. Sessions are in-memory (buffer dir survives stop for
 * export; API restart drops the registry, stated in the panel). */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const TIMESHIFT_DIR = path.join(process.cwd(), 'data', 'video-cache', 'timeshift');

interface TimeshiftSession {
  id: string;
  userId: string;
  sourceLabel: string;
  config: TimeshiftConfig;
  dir: string;
  startedAt: string;
  stoppedAt: string | null;
  proc: ReturnType<typeof Bun.spawn> | null;
  error: string | null;
}

const sessions = new Map<string, TimeshiftSession>();

function ownedSession(userId: string, id: string): TimeshiftSession {
  const session = sessions.get(id);
  if (!session || session.userId !== userId)
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Timeshift session not found' });
  return session;
}

async function listSegments(session: TimeshiftSession): Promise<TimeshiftSegment[]> {
  const names = (
    await readdir(session.dir).catch((error: unknown) => {
      ignoreCaughtError(
        'list segments in video recording',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return [] as string[];
    })
  )
    .filter((name) => /^seg-\d+\.ts$/.test(name))
    .sort();
  const segments: TimeshiftSegment[] = [];
  let startSec = 0;
  for (const name of names) {
    const info = await stat(path.join(session.dir, name)).catch((error: unknown) => {
      ignoreCaughtError(
        'names in video recording',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return null;
    });
    if (!info || info.size === 0) continue;
    segments.push({
      name,
      startSec,
      durationSec: session.config.segmentSec,
      sizeBytes: info.size,
    });
    startSec += session.config.segmentSec;
  }
  return segments;
}

async function publicSession(session: TimeshiftSession) {
  const segments = await listSegments(session);
  const stats = timeshiftBufferStats(segments);
  return {
    id: session.id,
    sourceLabel: session.sourceLabel,
    config: session.config,
    startedAt: session.startedAt,
    stoppedAt: session.stoppedAt,
    running: session.proc !== null,
    error: session.error,
    stats,
    description: describeTimeshiftBuffer(stats),
    maxBehindLiveSec: clampBehindLive(Number.MAX_SAFE_INTEGER, stats),
  };
}

/** http(s) live sources only, no credentials, no private literal hosts
 * (ffmpeg fetches directly, so keep the same posture as sout). */
function validateLiveUrl(raw: string): string {
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Not a valid URL' });
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:')
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Timeshift URL must be http(s)' });
  if (parsed.username || parsed.password)
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'URLs with credentials are refused' });
  const host = parsed.hostname.toLowerCase();
  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    /^(127\.|10\.|192\.168\.|169\.254\.|::1|0\.)/.test(host) ||
    /^172\.(1[6-9]|2\d|3[01])\./.test(host)
  )
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Private/loopback hosts are refused' });
  return parsed.toString();
}

export const videoRecordingProcedures = {
  timeshiftStart: hostProcedure
    .input(
      z.object({
        path: z.string().max(1024).nullable().default(null),
        url: z.string().max(2048).nullable().default(null),
        windowSec: z
          .number()
          .int()
          .min(60)
          .max(4 * 3600)
          .nullable()
          .default(null),
        segmentSec: z.number().int().min(2).max(10).nullable().default(null),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      if (!input.path && !input.url)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Give a workspace path or a live URL',
        });
      const config = normalizeTimeshiftConfig(input);
      let source: string;
      let label: string;
      const realtime: string[] = [];
      if (input.url) {
        source = validateLiveUrl(input.url);
        label = new URL(source).hostname;
      } else {
        const { abs } = resolveWorkspacePath(input.path!);
        await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
        const info = await stat(abs).catch((error: unknown) => {
          ignoreCaughtError(
            'timeshift start in video recording',
            error,
            'absent or unreadable path is the expected probe outcome',
          );
          return null;
        });
        if (!info?.isFile())
          throw new TRPCError({ code: 'NOT_FOUND', message: `Not a file: ${input.path}` });
        source = abs;
        label = path.basename(abs);
        realtime.push('-re'); // file simulates a live feed
      }
      const id = randomUUID();
      const dir = path.join(TIMESHIFT_DIR, id);
      await mkdir(dir, { recursive: true });
      const session: TimeshiftSession = {
        id,
        userId: ctx.session.user.id,
        sourceLabel: label,
        config,
        dir,
        startedAt: new Date().toISOString(),
        stoppedAt: null,
        proc: null,
        error: null,
      };
      sessions.set(id, session);
      const args = [
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        ...realtime,
        '-i',
        source,
        '-map',
        '0:v:0',
        '-map',
        '0:a:0?',
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-crf',
        '23',
        '-g',
        String(config.segmentSec * 30),
        '-sc_threshold',
        '0',
        '-c:a',
        'aac',
        '-f',
        'segment',
        '-segment_time',
        String(config.segmentSec),
        '-segment_wrap',
        String(timeshiftSegmentWrap(config)),
        '-segment_format',
        'mpegts',
        '-reset_timestamps',
        '1',
        path.join(dir, 'seg-%05d.ts'),
      ];
      const proc = Bun.spawn([FFMPEG, ...args], {
        stdout: 'ignore',
        stderr: 'pipe',
        stdin: 'pipe',
      });
      session.proc = proc;
      void (async () => {
        const text = await new Response(proc.stderr as ReadableStream<Uint8Array>)
          .text()
          .catch((error: unknown) => {
            ignoreCaughtError(
              'timeshift start in video recording',
              error,
              'unreadable response body is an expected probe outcome',
            );
            return '';
          });
        const code = await proc.exited;
        if (session.proc === proc) session.proc = null;
        session.stoppedAt = new Date().toISOString();
        if (code !== 0 && code !== 255 && text.trim())
          session.error = `ffmpeg exited ${code}: ${text.trim().slice(-300)}`;
      })();
      return publicSession(session);
    }),
  timeshiftStatus: hostProcedure
    .input(z.object({ id: z.string().uuid() }))
    .query(async ({ ctx, input }) => publicSession(ownedSession(ctx.session.user.id, input.id))),
  timeshiftStop: hostProcedure
    .input(z.object({ id: z.string().uuid(), discard: z.boolean().default(false) }))
    .mutation(async ({ ctx, input }) => {
      const session = ownedSession(ctx.session.user.id, input.id);
      if (session.proc) {
        try {
          (session.proc.stdin as { write(data: string): void }).write('q');
        } catch {
          session.proc.kill();
        }
        await Promise.race([
          session.proc.exited,
          new Promise((resolve) => setTimeout(resolve, 5000)),
        ]);
        if (session.proc) session.proc.kill();
        session.proc = null;
        session.stoppedAt = new Date().toISOString();
      }
      const result = await publicSession(session);
      if (input.discard) {
        sessions.delete(session.id);
        await rm(session.dir, { recursive: true, force: true });
      }
      return result;
    }),
  /** Export the buffered range (last N seconds, or everything) as one
   * stream-copy MKV in the recording directory. */
  timeshiftExport: hostProcedure
    .input(
      z.object({
        id: z.string().uuid(),
        behindLiveSec: z
          .number()
          .min(0)
          .max(4 * 3600)
          .nullable()
          .default(null),
        outputDir: z.string().max(512).default('video-output/recordings'),
        pattern: z.string().max(200).nullable().default(null),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const session = ownedSession(ctx.session.user.id, input.id);
      const segments = await listSegments(session);
      if (segments.length === 0)
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Nothing buffered yet' });
      const chosen =
        input.behindLiveSec === null
          ? segments
          : timeshiftExportSegments(segments, input.behindLiveSec);
      const dir = resolveWorkspacePath(input.outputDir);
      await assertWorkspacePathAllowed(dir.abs, { forbidInternalDirs: true });
      await mkdir(dir.abs, { recursive: true });
      const stem = recordingFileStem({
        pattern: input.pattern ?? '{title}-{date}-{time}',
        title: `${session.sourceLabel.replace(/\.[^.]+$/, '')}-timeshift`,
      });
      let name = `${stem}.mkv`;
      for (let i = 1; await Bun.file(path.join(dir.abs, name)).exists(); i++)
        name = `${stem}-${i}.mkv`;
      const listPath = path.join(session.dir, 'export-list.txt');
      await writeFile(
        listPath,
        concatListContent(chosen.map((s) => path.join(session.dir, s.name))),
      );
      const proc = Bun.spawn(
        [
          FFMPEG,
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          listPath,
          '-c',
          'copy',
          path.join(dir.abs, name),
        ],
        { stdout: 'ignore', stderr: 'pipe' },
      );
      const stderr = await new Response(proc.stderr as ReadableStream<Uint8Array>)
        .text()
        .catch((error: unknown) => {
          ignoreCaughtError(
            'timeshift export in video recording',
            error,
            'best-effort filesystem bookkeeping; the primary outcome stands',
          );
          return '';
        });
      const code = await proc.exited;
      if (code !== 0)
        throw new TRPCError({
          code: 'INTERNAL_SERVER_ERROR',
          message: `Timeshift export failed: ${stderr.trim().slice(-300)}`,
        });
      const info = await stat(path.join(dir.abs, name)).catch((error: unknown) => {
        ignoreCaughtError(
          'timeshift export in video recording',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
      return {
        outputPath: `${dir.rel ? `${dir.rel}/` : ''}${name}`,
        sizeBytes: info?.size ?? null,
        segmentCount: chosen.length,
        bufferedSec: chosen.reduce((sum, s) => sum + s.durationSec, 0),
      };
    }),
  /** Preview the recording filename a pattern produces (dialog). */
  recordingNamePreview: hostProcedure
    .input(
      z.object({
        pattern: z.string().max(200),
        title: z.string().max(512),
        container: z.string().max(16).default('mkv'),
      }),
    )
    .query(({ input }) => ({
      fileName: `${recordingFileStem({ pattern: input.pattern, title: input.title })}.${input.container}`,
    })),
  customProfileValidate: hostProcedure
    .input(
      z.object({
        container: z.string().max(16),
        videoCodec: z.string().max(32).nullable(),
        audioCodec: z.string().max(32).nullable(),
        crf: z.number().int().min(0).max(63).nullable().default(null),
        videoBitrateKbps: z.number().int().min(50).max(100_000).nullable().default(null),
        audioBitrateKbps: z.number().int().min(16).max(1536).nullable().default(null),
        maxHeight: z.number().int().min(144).max(4320).nullable().default(null),
        fps: z.number().min(1).max(120).nullable().default(null),
        faststart: z.boolean().default(false),
      }),
    )
    .query(({ input }) => validateCustomProfile(input)),
};
