/** Part 1 of 2 — split from ../video-convert.ts; entry re-exports all parts. */
import { randomUUID } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { buildConvertArgs } from '@dockflow/client/lib/build-convert-args';
import { buildSapPacket } from '@dockflow/client/lib/build-sap-packet';
import { buildSdp } from '@dockflow/client/lib/build-sdp';
import { outputNameFor } from '@dockflow/client/lib/output-name-for';
import { parseProgressSec } from '@dockflow/client/lib/parse-progress-sec';
import { profileById } from '@dockflow/client/lib/profile-by-id';
import { recordingFileStem } from '@dockflow/client/lib/recording-file-stem';
import { validateCustomProfile } from '@dockflow/client/lib/validate-custom-profile';
import { validateEncodingOptions } from '@dockflow/client/lib/validate-encoding-options';
import type { ConvertOptions, ConvertProfile } from '@dockflow/client/lib/video-convert';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { reportCaughtError } from '@dockflow/lib/caught-error/report-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { assertWorkspacePathAllowed } from '../assert-workspace-path-allowed';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { localOriginIp, SAP_GROUP, SAP_PORT } from '../video-sout';

export const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
export const SOUT_DIR = path.join(process.cwd(), 'data', 'video-cache', 'sout');
export const MAX_CONCURRENT = 2;

export type JobKind =
  'convert' | 'merge' | 'extract' | 'record' | 'sout-hls' | 'sout-http' | 'sout-push';
export type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

export interface VideoJob {
  id: string;
  userId: string;
  kind: JobKind;
  label: string;
  status: JobStatus;
  progressPct: number | null;
  elapsedSec: number | null;
  outputPath: string | null; // workspace-relative when file output
  sizeBytes: number | null;
  logTail: string;
  error: string | null;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  soutUrl: string | null;
  retry?: {
    sourceRel: string;
    profile: ConvertProfile;
    outputDir: string;
    options: ConvertOptionsInput;
    suffix?: string;
  };
}

export const jobs = new Map<string, VideoJob>();
export const procs = new Map<string, ReturnType<typeof Bun.spawn>>();
export const queue: Array<() => Promise<void>> = [];
export let running = 0;
export interface SoutTokenEntry {
  dir: string;
  userId: string;
  expiresAt: number;
  kind: 'hls' | 'http';
  /** Progressive-HTTP growing file; done flips when encoding ends. */
  file: string | null;
  done: boolean;
}
export const soutTokens = new Map<string, SoutTokenEntry>();

/** SAP announcer for a multicast udp/rtp push: RFC 2974 packet to
 * the SAP group every 30 s, deletion packet on stop. Send failures
 * are logged on the job and never fail the stream itself. */
export function startSapAnnouncer(
  job: VideoJob,
  destination: { host: string; port: number | null },
  name: string,
  ttl: number | null,
): () => void {
  const originIp = localOriginIp();
  const sdp = buildSdp({
    name,
    host: destination.host,
    port: destination.port ?? 5004,
    originIp,
    ttl,
  });
  const socket = createSocket('udp4');
  const send = (deletion: boolean) => {
    const packet = buildSapPacket({ sdp, originIp, deletion, msgIdHash: 0x19 });
    socket.send(packet, SAP_PORT, SAP_GROUP, (error) => {
      if (error) job.logTail += `\n[sap] announce failed: ${error.message}`;
    });
  };
  socket.on('error', (error) => {
    job.logTail += `\n[sap] socket error: ${error.message}`;
  });
  send(false);
  const timer = setInterval(() => send(false), 30_000);
  timer.unref?.();
  return () => {
    clearInterval(timer);
    send(true);
    setTimeout(() => socket.close(), 250).unref?.();
  };
}

export function publicJob(job: VideoJob) {
  const { retry: _retry, ...rest } = job;
  return { ...rest, canRetry: Boolean(job.retry) && job.status === 'failed' };
}

export async function pump() {
  while (running < MAX_CONCURRENT && queue.length) {
    const next = queue.shift()!;
    running++;
    fireAndForget(
      'next in video convert',
      next().finally(() => {
        running--;
        fireAndForget('pump in video convert', pump());
      }),
    );
  }
}
export function enqueue(task: () => Promise<void>) {
  queue.push(task);
  fireAndForget('pump in video convert', pump());
}

/** Run ffmpeg for a job: progress from -progress pipe, log tail kept,
 * cancel via procs map. Resolves exit code. */
export async function runFfmpeg(
  job: VideoJob,
  args: string[],
  durationSec: number | null,
  stdinPipe = false,
): Promise<number> {
  const proc = Bun.spawn([FFMPEG, ...args], {
    stdout: 'ignore',
    stderr: 'pipe',
    stdin: stdinPipe ? 'pipe' : 'ignore',
  });
  procs.set(job.id, proc);
  job.status = 'running';
  job.startedAt = new Date().toISOString();
  const reader = (proc.stderr as ReadableStream<Uint8Array>).getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      buffer = (buffer + chunk).slice(-8192);
      job.logTail = buffer;
      const sec = parseProgressSec(chunk);
      if (sec !== null) {
        job.elapsedSec = Math.round(sec * 10) / 10;
        if (durationSec && durationSec > 0)
          job.progressPct = Math.min(100, Math.round((sec / durationSec) * 100));
      }
    }
  } catch {
    /* stream closed on kill */
  }
  const code = await proc.exited;
  procs.delete(job.id);
  return code;
}

export async function finishJob(job: VideoJob, code: number, outputAbs: string | null) {
  job.finishedAt = new Date().toISOString();
  if (job.status === 'cancelled') return;
  if (code === 0) {
    job.status = 'done';
    job.progressPct = 100;
    if (outputAbs)
      job.sizeBytes =
        (
          await stat(outputAbs).catch((error: unknown) => {
            ignoreCaughtError(
              'finish job in video convert',
              error,
              'absent or unreadable path is the expected probe outcome',
            );
            return null;
          })
        )?.size ?? null;
  } else {
    job.status = 'failed';
    job.error = `ffmpeg exited ${code}: ${job.logTail.slice(-400)}`;
  }
}

export async function uniqueOutput(
  dirRel: string,
  name: string,
): Promise<{ abs: string; rel: string }> {
  const dir = resolveWorkspacePath(dirRel);
  await assertWorkspacePathAllowed(dir.abs, { forbidInternalDirs: true });
  await mkdir(dir.abs, { recursive: true });
  const ext = path.extname(name);
  const base = name.slice(0, name.length - ext.length);
  for (let i = 0; i < 1000; i++) {
    const candidate = i === 0 ? name : `${base}-${i}${ext}`;
    const abs = path.join(dir.abs, candidate);
    if (!(await Bun.file(abs).exists()))
      return { abs, rel: `${dir.rel ? `${dir.rel}/` : ''}${candidate}` };
  }
  throw new TRPCError({ code: 'INTERNAL_SERVER_ERROR', message: 'No free output name' });
}

export async function resolveInput(relPath: string): Promise<string> {
  const { abs } = resolveWorkspacePath(relPath);
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  const info = await stat(abs).catch((error: unknown) => {
    ignoreCaughtError(
      'resolve input in video convert',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
  if (!info?.isFile())
    throw new TRPCError({ code: 'NOT_FOUND', message: `Not a file: ${relPath}` });
  return abs;
}

export async function probe(abs: string) {
  const { probeFile } = await import('.././video');
  return probeFile(abs).catch((error: unknown) => {
    ignoreCaughtError(
      'probe in video convert',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return null;
  });
}

export const customProfileInput = z.object({
  container: z.enum([
    'mp4',
    'mkv',
    'webm',
    'ts',
    'mpg',
    'ogg',
    'avi',
    'flv',
    'mov',
    'wav',
    'mp3',
    'flac',
    'opus',
    'gif',
    'h264',
  ]),
  videoCodec: z
    .enum([
      'libx264',
      'libx265',
      'libsvtav1',
      'libvpx-vp9',
      'libvpx',
      'mpeg4',
      'mpeg2video',
      'mjpeg',
      'prores_ks',
      'copy',
      'gif',
    ])
    .nullable(),
  audioCodec: z
    .enum(['aac', 'libopus', 'libvorbis', 'libmp3lame', 'flac', 'ac3', 'pcm_s16le', 'alac', 'copy'])
    .nullable(),
  crf: z.number().int().min(0).max(63).nullable().default(null),
  videoBitrateKbps: z.number().int().min(50).max(100_000).nullable().default(null),
  audioBitrateKbps: z.number().int().min(16).max(1536).nullable().default(null),
  maxHeight: z.number().int().min(144).max(4320).nullable().default(null),
  fps: z.number().min(1).max(120).nullable().default(null),
  preset: z.string().max(32).nullable().default(null),
  faststart: z.boolean().default(false),
});

export const convertOptionsInput = z
  .object({
    startSec: z.number().min(0).nullable().default(null),
    endSec: z.number().min(0).nullable().default(null),
    audioStream: z.number().int().min(0).nullable().default(null),
    subtitleStream: z.number().int().min(0).nullable().default(null),
    burnSubtitleStream: z.number().int().min(0).nullable().default(null),
    watermarkText: z.string().max(120).nullable().default(null),
    logoPath: z.string().max(1024).nullable().default(null),
    logoPosition: z
      .enum(['top-left', 'top-right', 'bottom-left', 'bottom-right', 'center'])
      .default('bottom-right'),
    logoOpacity: z.number().min(0.05).max(1).default(0.85),
    logoScalePct: z.number().int().min(2).max(100).default(18),
    loudnessNormalize: z.boolean().default(false),
    twoPass: z.boolean().default(false),
    keepMetadata: z.boolean().default(true),
    scaleHeight: z.number().int().min(144).max(4320).nullable().default(null),
    rateControl: z.enum(['crf', 'abr', 'cbr']).nullable().default(null),
    maxrateKbps: z.number().int().min(50).max(200_000).nullable().default(null),
    bufsizeKbps: z.number().int().min(50).max(400_000).nullable().default(null),
    gopFrames: z.number().int().min(1).max(1000).nullable().default(null),
    bFrames: z.number().int().min(0).max(16).nullable().default(null),
    tune: z.string().max(32).nullable().default(null),
    encoderProfile: z.string().max(32).nullable().default(null),
    encoderLevel: z.string().max(8).nullable().default(null),
    fragmentedMp4: z.boolean().default(false),
  })
  .prefault({});

export type ConvertOptionsInput = z.infer<typeof convertOptionsInput>;

export function resolveProfile(
  profileId: string | undefined,
  custom: z.infer<typeof customProfileInput> | undefined,
): ConvertProfile {
  if (custom) {
    const validation = validateCustomProfile(custom);
    if (!validation.ok)
      throw new TRPCError({ code: 'BAD_REQUEST', message: validation.errors.join('; ') });
    return { id: 'custom', label: 'Custom', ...custom };
  }
  const profile = profileById(profileId ?? 'mp4-h264');
  if (!profile)
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Unknown profile: ${profileId}` });
  return profile;
}

export function newJob(userId: string, kind: JobKind, label: string): VideoJob {
  const job: VideoJob = {
    id: randomUUID(),
    userId,
    kind,
    label,
    status: 'queued',
    progressPct: null,
    elapsedSec: null,
    outputPath: null,
    sizeBytes: null,
    logTail: '',
    error: null,
    createdAt: new Date().toISOString(),
    startedAt: null,
    finishedAt: null,
    soutUrl: null,
  };
  jobs.set(job.id, job);
  // Keep registry bounded: drop oldest finished beyond 200.
  const finished = [...jobs.values()].filter((j) => j.finishedAt);
  if (finished.length > 200)
    for (const old of finished.slice(0, finished.length - 200)) jobs.delete(old.id);
  return job;
}

export async function startConvertJob(input: {
  userId: string;
  sourceRel: string;
  profile: ConvertProfile;
  outputDir: string;
  options: ConvertOptionsInput;
  suffix?: string;
}): Promise<VideoJob> {
  const encoding = validateEncodingOptions({
    videoCodec: input.profile.videoCodec,
    container: input.profile.container,
    crf: input.profile.crf,
    videoBitrateKbps: input.profile.videoBitrateKbps,
    preset: input.profile.preset,
    options: input.options,
  });
  if (!encoding.ok)
    throw new TRPCError({ code: 'BAD_REQUEST', message: encoding.errors.join('; ') });
  const abs = await resolveInput(input.sourceRel);
  const probed = await probe(abs);
  const { logoPath, logoPosition, logoOpacity, logoScalePct, ...restOptions } = input.options;
  const options: ConvertOptions = { ...restOptions, burnSubtitle: null, logo: null };
  if (logoPath) {
    if (!/\.(png|jpe?g|webp|gif|bmp)$/i.test(logoPath))
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Logo must be a PNG/JPEG/WebP/GIF/BMP image',
      });
    options.logo = {
      path: await resolveInput(logoPath),
      position: logoPosition,
      opacity: logoOpacity,
      scalePct: logoScalePct,
    };
  }
  if (input.options.burnSubtitleStream !== null) {
    const subs = (probed?.streams ?? []).filter((s) => s.kind === 'subtitle');
    const ordinal = subs.findIndex((s) => s.index === input.options.burnSubtitleStream);
    if (ordinal < 0)
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Burn subtitle stream not found' });
    const { isBitmapSubtitle } = await import('.././video');
    // Text subs burn via the subtitles filter; bitmap subs (PGS/VobSub)
    // overlay-burn through filter_complex (slice 18).
    if (isBitmapSubtitle(subs[ordinal]!.codec))
      options.burnBitmapSubtitle = input.options.burnSubtitleStream;
    else options.burnSubtitle = ordinal;
  }
  const out = await uniqueOutput(
    input.outputDir,
    outputNameFor(path.basename(input.sourceRel), input.profile, input.suffix ?? ''),
  );
  const job = newJob(
    input.userId,
    'convert',
    `${path.basename(input.sourceRel)} → ${input.profile.label}`,
  );
  job.outputPath = out.rel;
  job.retry = {
    sourceRel: input.sourceRel,
    profile: input.profile,
    outputDir: input.outputDir,
    options: input.options,
    ...(input.suffix ? { suffix: input.suffix } : {}),
  };
  const duration =
    probed?.durationSec != null
      ? Math.max(0, (input.options.endSec ?? probed.durationSec) - (input.options.startSec ?? 0))
      : null;
  enqueue(async () => {
    const cancelled = () => job.status === 'cancelled';
    if (cancelled()) return;
    try {
      let code = 0;
      if (
        input.options.twoPass &&
        input.profile.videoCodec &&
        input.profile.videoCodec !== 'copy'
      ) {
        const passLog = path.join(path.dirname(out.abs), `.pass-${job.id}`);
        code = await runFfmpeg(
          job,
          buildConvertArgs({
            inputPath: abs,
            outputPath: out.abs,
            profile: input.profile,
            options,
            pass: 1,
            passLogPrefix: passLog,
          }),
          duration,
        );
        if (code === 0 && !cancelled())
          code = await runFfmpeg(
            job,
            buildConvertArgs({
              inputPath: abs,
              outputPath: out.abs,
              profile: input.profile,
              options,
              pass: 2,
              passLogPrefix: passLog,
            }),
            duration,
          );
      } else {
        code = await runFfmpeg(
          job,
          buildConvertArgs({
            inputPath: abs,
            outputPath: out.abs,
            profile: input.profile,
            options,
          }),
          duration,
        );
      }
      await finishJob(job, code, out.abs);
    } catch (error) {
      job.status = 'failed';
      job.error = error instanceof Error ? error.message : String(error);
      job.finishedAt = new Date().toISOString();
    }
  });
  return job;
}

/* Scheduled recordings (in-memory timers; recurrence daily/weekly). */
export interface Schedule {
  id: string;
  userId: string;
  path: string;
  profileId: string;
  startAt: string;
  durationSec: number;
  recurrence: 'none' | 'daily' | 'weekly';
  outputDir: string;
  pattern: string | null;
  timer: ReturnType<typeof setTimeout> | null;
}
export const schedules = new Map<string, Schedule>();

export async function startRecordJob(input: {
  userId: string;
  sourceRel: string;
  profile: ConvertProfile;
  outputDir: string;
  maxDurationSec: number | null;
  splitSec: number | null;
  pattern?: string | null;
}): Promise<VideoJob> {
  const abs = await resolveInput(input.sourceRel);
  const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const name = input.pattern
    ? `${recordingFileStem({ pattern: input.pattern, title: path.basename(input.sourceRel).replace(/\.[^.]+$/, '') })}.${input.profile.container}`
    : outputNameFor(path.basename(input.sourceRel), input.profile, `-rec-${stamp}`);
  const out = await uniqueOutput(input.outputDir, name);
  const job = newJob(input.userId, 'record', `Record ${path.basename(input.sourceRel)}`);
  job.outputPath = out.rel;
  // Recording runs outside the convert queue (realtime -re read).
  void (async () => {
    const args = [
      '-hide_banner',
      '-loglevel',
      'error',
      '-nostats',
      '-progress',
      'pipe:2',
      '-y',
      '-re',
      '-i',
      abs,
    ];
    if (input.maxDurationSec) args.push('-t', String(input.maxDurationSec));
    if (input.profile.videoCodec === 'copy') args.push('-c', 'copy');
    else {
      if (input.profile.videoCodec)
        args.push(
          '-c:v',
          input.profile.videoCodec,
          ...(input.profile.crf !== null ? ['-crf', String(input.profile.crf)] : []),
        );
      if (input.profile.audioCodec) args.push('-c:a', input.profile.audioCodec);
    }
    if (input.splitSec) {
      args.push(
        '-f',
        'segment',
        '-segment_time',
        String(input.splitSec),
        '-reset_timestamps',
        '1',
        out.abs.replace(/(\.[^.]+)$/, '-%03d$1'),
      );
    } else args.push(out.abs);
    const code = await runFfmpeg(job, args, input.maxDurationSec, true);
    await finishJob(job, job.status === 'cancelled' ? 0 : code, out.abs);
    if (job.status === 'cancelled') job.status = 'done'; // stopped recording is a finished file
  })();
  return job;
}

export function armSchedule(schedule: Schedule) {
  const delay = new Date(schedule.startAt).getTime() - Date.now();
  if (delay > 2_147_000_000) return; // beyond timer range; stays listed
  schedule.timer = setTimeout(
    () => {
      void (async () => {
        const profile = profileById(schedule.profileId) ?? profileById('remux-mkv')!;
        await startRecordJob({
          userId: schedule.userId,
          sourceRel: schedule.path,
          profile,
          outputDir: schedule.outputDir,
          pattern: schedule.pattern,
          maxDurationSec: schedule.durationSec,
          splitSec: null,
        }).catch((error: unknown) => {
          reportCaughtError('arm schedule in video convert', error);
          return null;
        });
        if (schedule.recurrence !== 'none') {
          const next = new Date(schedule.startAt);
          next.setDate(next.getDate() + (schedule.recurrence === 'daily' ? 1 : 7));
          schedule.startAt = next.toISOString();
          armSchedule(schedule);
        } else schedules.delete(schedule.id);
      })();
    },
    Math.max(0, delay),
  );
}
