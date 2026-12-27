import { randomBytes, randomUUID } from 'node:crypto';
import { createSocket } from 'node:dgram';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { omitUndefined } from '../lib/omit-undefined';
import {
  buildConvertArgs,
  buildExtractArgs,
  CONVERT_PROFILES,
  type ConvertOptions,
  type ConvertProfile,
  concatListContent,
  outputNameFor,
  parseProgressSec,
  profileById,
  validateSoutUrl,
} from '../lib/video-convert';
import { MUXERS, VIDEO_ENCODERS, validateEncodingOptions } from '../lib/video-encoding';
import { recordingFileStem, validateCustomProfile } from '../lib/video-recording';
import {
  applySoutUrlOptions,
  buildSapPacket,
  buildSdp,
  buildTeeOutput,
  parseSoutDestination,
  type TeeSlave,
} from '../lib/video-sout';
import { hostProcedure } from './procedure';
import { localOriginIp, SAP_GROUP, SAP_PORT } from './video-sout';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from './workspace-path';

/**
 * Video slice 4 (docs/plans/video-player.md §9.4): convert / record /
 * stream-out as server jobs. Jobs survive panel close (server state of
 * record, queue of 2 encoder slots, progress + log tail + cancel);
 * they do not survive API restart (in-memory registry — persistence
 * is a later slice, stated in plan status). All procedures host-gated
 * and auto-projected as MCP tools. ffmpeg argv is built only from
 * typed parameters (src/lib/video-convert.ts), never shell strings.
 */

const FFMPEG = process.env.DOCKFLOW_FFMPEG ?? 'ffmpeg';
const SOUT_DIR = path.join(process.cwd(), 'data', 'video-cache', 'sout');
const MAX_CONCURRENT = 2;

type JobKind = 'convert' | 'merge' | 'extract' | 'record' | 'sout-hls' | 'sout-http' | 'sout-push';
type JobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';

interface VideoJob {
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

const jobs = new Map<string, VideoJob>();
const procs = new Map<string, ReturnType<typeof Bun.spawn>>();
const queue: Array<() => Promise<void>> = [];
let running = 0;
interface SoutTokenEntry {
  dir: string;
  userId: string;
  expiresAt: number;
  kind: 'hls' | 'http';
  /** Progressive-HTTP growing file; done flips when encoding ends. */
  file: string | null;
  done: boolean;
}
const soutTokens = new Map<string, SoutTokenEntry>();

/** SAP announcer for a multicast udp/rtp push: RFC 2974 packet to
 * the SAP group every 30 s, deletion packet on stop. Send failures
 * are logged on the job and never fail the stream itself. */
function startSapAnnouncer(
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

function publicJob(job: VideoJob) {
  const { retry: _retry, ...rest } = job;
  return { ...rest, canRetry: Boolean(job.retry) && job.status === 'failed' };
}

async function pump() {
  while (running < MAX_CONCURRENT && queue.length) {
    const next = queue.shift()!;
    running++;
    void next().finally(() => {
      running--;
      void pump();
    });
  }
}
function enqueue(task: () => Promise<void>) {
  queue.push(task);
  void pump();
}

/** Run ffmpeg for a job: progress from -progress pipe, log tail kept,
 * cancel via procs map. Resolves exit code. */
async function runFfmpeg(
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

async function finishJob(job: VideoJob, code: number, outputAbs: string | null) {
  job.finishedAt = new Date().toISOString();
  if (job.status === 'cancelled') return;
  if (code === 0) {
    job.status = 'done';
    job.progressPct = 100;
    if (outputAbs) job.sizeBytes = (await stat(outputAbs).catch(() => null))?.size ?? null;
  } else {
    job.status = 'failed';
    job.error = `ffmpeg exited ${code}: ${job.logTail.slice(-400)}`;
  }
}

async function uniqueOutput(dirRel: string, name: string): Promise<{ abs: string; rel: string }> {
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

async function resolveInput(relPath: string): Promise<string> {
  const { abs } = resolveWorkspacePath(relPath);
  await assertWorkspacePathAllowed(abs, { forbidInternalDirs: true });
  const info = await stat(abs).catch(() => null);
  if (!info?.isFile())
    throw new TRPCError({ code: 'NOT_FOUND', message: `Not a file: ${relPath}` });
  return abs;
}

async function probe(abs: string) {
  const { probeFile } = await import('./video');
  return probeFile(abs).catch(() => null);
}

const customProfileInput = z.object({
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

const convertOptionsInput = z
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

type ConvertOptionsInput = z.infer<typeof convertOptionsInput>;

function resolveProfile(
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

function newJob(userId: string, kind: JobKind, label: string): VideoJob {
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

async function startConvertJob(input: {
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
    const { isBitmapSubtitle } = await import('./video');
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
interface Schedule {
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
const schedules = new Map<string, Schedule>();

async function startRecordJob(input: {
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

function armSchedule(schedule: Schedule) {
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
        }).catch(() => null);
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

export const videoConvertProcedures = {
  convertProfiles: hostProcedure.query(() => CONVERT_PROFILES),
  encodingCatalogue: hostProcedure.query(() => ({ muxers: MUXERS, videoEncoders: VIDEO_ENCODERS })),
  jobRetry: hostProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const job = jobs.get(input.id);
      if (!job || job.userId !== ctx.session.user.id || !job.retry)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown or non-retryable job' });
      if (job.status !== 'failed')
        throw new TRPCError({ code: 'BAD_REQUEST', message: 'Only failed jobs can be retried' });
      const created = await startConvertJob({ userId: ctx.session.user.id, ...job.retry });
      return publicJob(created);
    }),
  convert: hostProcedure
    .input(
      z.object({
        paths: z.array(z.string().min(1).max(1024)).min(1).max(50),
        profileId: z.string().max(64).optional(),
        customProfile: customProfileInput.optional(),
        outputDir: z.string().max(512).default('video-output'),
        options: convertOptionsInput,
        splitByChapters: z.boolean().default(false),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const profile = resolveProfile(input.profileId, input.customProfile);
      const created: VideoJob[] = [];
      for (const sourceRel of input.paths) {
        if (input.splitByChapters) {
          const abs = await resolveInput(sourceRel);
          const probed = await probe(abs);
          const chapters = probed?.chapters ?? [];
          if (!chapters.length)
            throw new TRPCError({ code: 'BAD_REQUEST', message: `No chapters in ${sourceRel}` });
          for (const [i, chapter] of chapters.entries()) {
            created.push(
              await startConvertJob({
                userId: ctx.session.user.id,
                sourceRel,
                profile,
                outputDir: input.outputDir,
                options: { ...input.options, startSec: chapter.startSec, endSec: chapter.endSec },
                suffix: `-ch${String(i + 1).padStart(2, '0')}`,
              }),
            );
          }
        } else {
          created.push(
            await startConvertJob({
              userId: ctx.session.user.id,
              sourceRel,
              profile,
              outputDir: input.outputDir,
              options: input.options,
            }),
          );
        }
      }
      return created.map(publicJob);
    }),
  merge: hostProcedure
    .input(
      z.object({
        paths: z.array(z.string().min(1).max(1024)).min(2).max(50),
        profileId: z.string().max(64).default('remux-mkv'),
        outputDir: z.string().max(512).default('video-output'),
        outputName: z.string().max(200).optional(),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const profile = resolveProfile(input.profileId, undefined);
      const absPaths = await Promise.all(input.paths.map(resolveInput));
      const out = await uniqueOutput(
        input.outputDir,
        input.outputName ?? outputNameFor(path.basename(input.paths[0]!), profile, '-merged'),
      );
      const job = newJob(ctx.session.user.id, 'merge', `Merge ${input.paths.length} files`);
      job.outputPath = out.rel;
      enqueue(async () => {
        const listFile = path.join(path.dirname(out.abs), `.concat-${job.id}.txt`);
        await Bun.write(listFile, concatListContent(absPaths));
        const base = [
          '-hide_banner',
          '-loglevel',
          'error',
          '-nostats',
          '-progress',
          'pipe:2',
          '-y',
          '-f',
          'concat',
          '-safe',
          '0',
          '-i',
          listFile,
        ];
        let code = await runFfmpeg(
          job,
          [
            ...base,
            ...(profile.videoCodec === 'copy'
              ? ['-c', 'copy']
              : ['-c:v', profile.videoCodec ?? 'libx264', '-c:a', profile.audioCodec ?? 'aac']),
            out.abs,
          ],
          null,
        );
        if (code !== 0 && profile.videoCodec === 'copy' && job.status !== 'cancelled') {
          job.logTail += '\n[merge] stream copy failed, re-encoding fallback\n';
          code = await runFfmpeg(
            job,
            [...base, '-c:v', 'libx264', '-crf', '20', '-c:a', 'aac', out.abs],
            null,
          );
        }
        await Bun.file(listFile)
          .delete()
          .catch(() => null);
        await finishJob(job, code, out.abs);
      });
      return publicJob(job);
    }),
  extract: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        kind: z.enum(['frames', 'subtitle', 'audio']),
        streamIndex: z.number().int().min(0).nullable().default(null),
        everySec: z.number().min(1).max(3600).default(10),
        format: z.enum(['srt', 'ass', 'vtt']).default('srt'),
        outputDir: z.string().max(512).default('video-output'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const abs = await resolveInput(input.path);
      const base = path.basename(input.path).replace(/\.[^.]+$/, '');
      const name =
        input.kind === 'frames'
          ? `${base}-frame-%04d.jpg`
          : input.kind === 'subtitle'
            ? `${base}.${input.format}`
            : `${base}-audio.mka`;
      const out = await uniqueOutput(input.outputDir, name.replace('%04d', '0001'));
      const outputAbs = input.kind === 'frames' ? out.abs.replace('0001', '%04d') : out.abs;
      const job = newJob(ctx.session.user.id, 'extract', `Extract ${input.kind} · ${base}`);
      job.outputPath = out.rel;
      enqueue(async () => {
        const code = await runFfmpeg(
          job,
          buildExtractArgs({
            inputPath: abs,
            outputPath: outputAbs,
            kind: input.kind,
            streamIndex: input.streamIndex,
            everySec: input.everySec,
            format: input.format,
          }),
          null,
        );
        await finishJob(job, code, input.kind === 'frames' ? null : out.abs);
      });
      return publicJob(job);
    }),
  recordStart: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        profileId: z.string().max(64).default('remux-mkv'),
        outputDir: z.string().max(512).default('video-output/recordings'),
        pattern: z.string().max(200).nullable().default(null),
        maxDurationSec: z
          .number()
          .int()
          .min(1)
          .max(24 * 3600)
          .nullable()
          .default(null),
        splitSec: z
          .number()
          .int()
          .min(10)
          .max(24 * 3600)
          .nullable()
          .default(null),
      }),
    )
    .mutation(async ({ ctx, input }) =>
      publicJob(
        await startRecordJob({
          userId: ctx.session.user.id,
          sourceRel: input.path,
          profile: resolveProfile(input.profileId, undefined),
          outputDir: input.outputDir,
          pattern: input.pattern,
          maxDurationSec: input.maxDurationSec,
          splitSec: input.splitSec,
        }),
      ),
    ),
  scheduleRecord: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        profileId: z.string().max(64).default('remux-mkv'),
        startAt: z.string().datetime(),
        durationSec: z
          .number()
          .int()
          .min(1)
          .max(24 * 3600),
        recurrence: z.enum(['none', 'daily', 'weekly']).default('none'),
        outputDir: z.string().max(512).default('video-output/recordings'),
        pattern: z.string().max(200).nullable().default(null),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      await resolveInput(input.path);
      const schedule: Schedule = {
        id: randomUUID(),
        userId: ctx.session.user.id,
        path: input.path,
        profileId: input.profileId,
        startAt: input.startAt,
        durationSec: input.durationSec,
        recurrence: input.recurrence,
        outputDir: input.outputDir,
        pattern: input.pattern,
        timer: null,
      };
      schedules.set(schedule.id, schedule);
      armSchedule(schedule);
      const { timer: _timer, ...rest } = schedule;
      return rest;
    }),
  schedules: hostProcedure.query(({ ctx }) =>
    [...schedules.values()]
      .filter((s) => s.userId === ctx.session.user.id)
      .map(({ timer: _timer, ...rest }) => rest),
  ),
  scheduleCancel: hostProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(({ ctx, input }) => {
      const schedule = schedules.get(input.id);
      if (schedule?.userId === ctx.session.user.id) {
        if (schedule.timer) clearTimeout(schedule.timer);
        schedules.delete(input.id);
      }
      return { cancelled: true };
    }),
  soutStart: hostProcedure
    .input(
      z.object({
        path: z.string().min(1).max(1024),
        destination: z.discriminatedUnion('kind', [
          z.object({ kind: z.literal('hls') }),
          z.object({ kind: z.literal('http') }),
          z.object({ kind: z.literal('push'), url: z.string().min(1).max(2048) }),
        ]),
        profileId: z.string().max(64).default('ts-h264'),
        alsoRecord: z.boolean().default(false),
        /** Duplicate output: a second push destination fed by the
         * same encode through the tee muxer. */
        alsoPushUrl: z.string().min(1).max(2048).nullable().default(null),
        ttl: z.number().int().min(1).max(255).nullable().default(null),
        sapAnnounce: z.boolean().default(false),
        sapName: z.string().max(200).default('Dockflow stream'),
      }),
    )
    .mutation(async ({ ctx, input }) => {
      const abs = await resolveInput(input.path);
      const profile = resolveProfile(input.profileId, undefined);
      const pushUrls: string[] = [];
      if (input.destination.kind === 'push') pushUrls.push(input.destination.url);
      if (input.alsoPushUrl) pushUrls.push(input.alsoPushUrl);
      for (const url of pushUrls) {
        const check = validateSoutUrl(url);
        if (!check.ok)
          throw new TRPCError(
            omitUndefined({ code: 'BAD_REQUEST' as const, message: check.reason }),
          );
      }
      const sapTarget = pushUrls
        .map((url) => parseSoutDestination(url))
        .find(
          (parsed) =>
            parsed.ok &&
            parsed.destination.multicast &&
            ['udp', 'rtp'].includes(parsed.destination.scheme),
        );
      if (input.sapAnnounce && (!sapTarget || !sapTarget.ok))
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'SAP announcement needs a multicast udp/rtp destination',
        });
      const job = newJob(
        ctx.session.user.id,
        input.destination.kind === 'hls'
          ? 'sout-hls'
          : input.destination.kind === 'http'
            ? 'sout-http'
            : 'sout-push',
        `Stream out ${path.basename(input.path)}`,
      );
      const encode =
        profile.videoCodec === 'copy'
          ? ['-c', 'copy']
          : [
              '-c:v',
              profile.videoCodec ?? 'libx264',
              ...(profile.crf !== null ? ['-crf', String(profile.crf)] : []),
              '-g',
              '60',
              '-c:a',
              profile.audioCodec ?? 'aac',
            ];
      const pushSlave = (url: string): TeeSlave => {
        const applied = applySoutUrlOptions(url, { ttl: input.ttl });
        for (const warning of applied.warnings) job.logTail += `\n[sout] ${warning}`;
        return {
          format: url.startsWith('rtmp') ? 'flv' : 'mpegts',
          target: applied.url,
        };
      };
      const slaves: TeeSlave[] = [];
      let tokenEntry: SoutTokenEntry | null = null;
      if (input.destination.kind === 'hls' || input.destination.kind === 'http') {
        const dir = path.join(SOUT_DIR, job.id);
        await mkdir(dir, { recursive: true });
        const token = randomBytes(24).toString('base64url');
        tokenEntry = {
          dir,
          userId: ctx.session.user.id,
          expiresAt: Date.now() + 6 * 3600_000,
          kind: input.destination.kind,
          file: input.destination.kind === 'http' ? path.join(dir, 'stream.ts') : null,
          done: false,
        };
        soutTokens.set(token, tokenEntry);
        if (input.destination.kind === 'hls') {
          job.soutUrl = `/api/video/sout/${token}/index.m3u8`;
          slaves.push({
            format: 'hls',
            options:
              'hls_time=4:hls_segment_type=fmp4:hls_flags=independent_segments+delete_segments:hls_list_size=10',
            target: path.join(dir, 'index.m3u8'),
          });
        } else {
          job.soutUrl = `/api/video/sout/${token}/stream.ts`;
          slaves.push({ format: 'mpegts', target: tokenEntry.file! });
        }
      } else {
        slaves.push(pushSlave(input.destination.url));
      }
      if (input.alsoRecord) {
        const rec = await uniqueOutput(
          'video-output/recordings',
          outputNameFor(path.basename(input.path), profile, '-sout'),
        );
        job.outputPath = rec.rel;
        const recordFormat =
          profile.container === 'ts'
            ? 'mpegts'
            : profile.container === 'mkv'
              ? 'matroska'
              : profile.container;
        slaves.push({ format: recordFormat, target: rec.abs });
      }
      if (input.alsoPushUrl) slaves.push(pushSlave(input.alsoPushUrl));
      const stopSap =
        input.sapAnnounce && sapTarget?.ok
          ? startSapAnnouncer(job, sapTarget.destination, input.sapName, input.ttl)
          : null;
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
          ...encode,
        ];
        if (slaves.length === 1 && slaves[0]!.format === 'hls') {
          args.push(
            '-f',
            'hls',
            '-hls_time',
            '4',
            '-hls_segment_type',
            'fmp4',
            '-hls_flags',
            'independent_segments+delete_segments',
            '-hls_list_size',
            '10',
            slaves[0]!.target,
          );
        } else if (slaves.length === 1) {
          args.push('-f', slaves[0]!.format, slaves[0]!.target);
        } else {
          // Tee slaves (matroska especially) need global headers or
          // the slave header write fails and the recording is empty.
          args.push('-flags', '+global_header', '-f', 'tee', buildTeeOutput(slaves));
        }
        const code = await runFfmpeg(job, args, null, true);
        stopSap?.();
        if (tokenEntry) tokenEntry.done = true;
        await finishJob(job, job.status === 'cancelled' ? 0 : code, null);
        if (job.status === 'cancelled') job.status = 'done';
      })();
      return publicJob(job);
    }),
  jobs: hostProcedure.query(({ ctx }) =>
    [...jobs.values()]
      .filter((j) => j.userId === ctx.session.user.id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .slice(0, 100)
      .map(publicJob),
  ),
  jobCancel: hostProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(async ({ ctx, input }) => {
      const job = jobs.get(input.id);
      if (!job || job.userId !== ctx.session.user.id)
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown job' });
      if (job.status === 'queued') {
        job.status = 'cancelled';
        job.finishedAt = new Date().toISOString();
      } else if (job.status === 'running') {
        job.status = 'cancelled';
        const proc = procs.get(job.id);
        if (proc) {
          // Graceful 'q' for record/sout (finalises muxer), kill otherwise.
          if ((job.kind === 'record' || job.kind.startsWith('sout')) && proc.stdin) {
            try {
              (proc.stdin as { write(data: string): void }).write('q');
            } catch {
              proc.kill();
            }
            setTimeout(() => procs.get(job.id)?.kill(), 5000);
          } else proc.kill();
        }
      }
      return publicJob(job);
    }),
};

/** Tokenised stream-out surface (no cookie: the token is the
 * credential, 6 h expiry, bound to the owning account's job).
 * HLS segments are static files; progressive HTTP (`stream.ts`)
 * streams the growing MPEG-TS file chunked while encoding and
 * honours Range once the encode has finished. */
export async function handleSoutRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  const match =
    /^\/api\/video\/sout\/([A-Za-z0-9_-]+)\/(index\.m3u8|init\.mp4|seg\d+\.m4s|stream\.ts|.+\.ts)$/.exec(
      url.pathname,
    );
  if (!match) return null;
  const entry = soutTokens.get(match[1]!);
  if (!entry || entry.expiresAt < Date.now())
    return Response.json({ error: 'stream token expired or unknown' }, { status: 403 });
  const name = path.basename(match[2]!);
  if (name === 'stream.ts' && entry.kind === 'http' && entry.file) {
    const filePath = entry.file;
    const range = request.headers.get('range');
    if (entry.done && range) {
      const info = await stat(filePath).catch(() => null);
      if (!info) return Response.json({ error: 'stream not ready' }, { status: 404 });
      const rangeMatch = /^bytes=(\d*)-(\d*)$/.exec(range.trim());
      if (rangeMatch) {
        const start = rangeMatch[1] ? Number(rangeMatch[1]) : 0;
        const end = rangeMatch[2] ? Math.min(Number(rangeMatch[2]), info.size - 1) : info.size - 1;
        if (start > end || start >= info.size)
          return new Response(null, {
            status: 416,
            headers: { 'content-range': `bytes */${info.size}` },
          });
        return new Response(Bun.file(filePath).slice(start, end + 1), {
          status: 206,
          headers: {
            'content-type': 'video/mp2t',
            'content-range': `bytes ${start}-${end}/${info.size}`,
            'accept-ranges': 'bytes',
            'cache-control': 'no-cache',
            'access-control-allow-origin': '*',
          },
        });
      }
    }
    let offset = 0;
    let cancelled = false;
    const stream = new ReadableStream<Uint8Array>({
      async pull(controller) {
        for (;;) {
          if (cancelled) return;
          const info = await stat(filePath).catch(() => null);
          const size = info?.size ?? 0;
          if (size > offset) {
            const chunk = new Uint8Array(
              await Bun.file(filePath).slice(offset, size).arrayBuffer(),
            );
            offset = size;
            controller.enqueue(chunk);
            return;
          }
          if (entry.done) {
            controller.close();
            return;
          }
          await new Promise((resolve) => setTimeout(resolve, 250));
        }
      },
      cancel() {
        cancelled = true;
      },
    });
    return new Response(stream, {
      headers: {
        'content-type': 'video/mp2t',
        'cache-control': 'no-cache',
        'access-control-allow-origin': '*',
      },
    });
  }
  const file = Bun.file(path.join(entry.dir, name));
  if (!(await file.exists())) return Response.json({ error: 'segment not ready' }, { status: 404 });
  return new Response(file, {
    headers: {
      'content-type': name.endsWith('.m3u8')
        ? 'application/vnd.apple.mpegurl'
        : 'video/iso.segment',
      'cache-control': 'no-cache',
      'access-control-allow-origin': '*',
    },
  });
}
