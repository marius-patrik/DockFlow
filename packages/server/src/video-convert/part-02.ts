/** Part 2 of 2 — split from ../video-convert.ts; entry re-exports all parts. */
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { applySoutUrlOptions } from '@dockflow/client/lib/apply-sout-url-options';
import { buildExtractArgs } from '@dockflow/client/lib/build-extract-args';
import { buildTeeOutput } from '@dockflow/client/lib/build-tee-output';
import { concatListContent } from '@dockflow/client/lib/concat-list-content';
import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { outputNameFor } from '@dockflow/client/lib/output-name-for';
import { parseSoutDestination } from '@dockflow/client/lib/parse-sout-destination';
import { validateSoutUrl } from '@dockflow/client/lib/validate-sout-url';
import { CONVERT_PROFILES } from '@dockflow/client/lib/video-convert';
import { MUXERS, VIDEO_ENCODERS } from '@dockflow/client/lib/video-encoding';
import type { TeeSlave } from '@dockflow/client/lib/video-sout';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { omitUndefined } from '@dockflow/lib/omit-undefined';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { hostProcedure } from '../procedure';
import type { Schedule, SoutTokenEntry, VideoJob } from './part-01';
import {
  armSchedule,
  convertOptionsInput,
  customProfileInput,
  enqueue,
  finishJob,
  jobs,
  newJob,
  probe,
  procs,
  publicJob,
  resolveInput,
  resolveProfile,
  runFfmpeg,
  SOUT_DIR,
  schedules,
  soutTokens,
  startConvertJob,
  startRecordJob,
  startSapAnnouncer,
  uniqueOutput,
} from './part-01';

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
          .catch((error: unknown) => {
            ignoreCaughtError(
              'merge in video convert',
              error,
              'best-effort teardown; the primary outcome is already decided',
            );
            return null;
          });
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
      fireAndForget(
        'sout start in video convert',
        (async () => {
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
        })(),
      );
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
      const info = await stat(filePath).catch((error: unknown) => {
        ignoreCaughtError(
          'handle sout request in video convert',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return null;
      });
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
          const info = await stat(filePath).catch((error: unknown) => {
            ignoreCaughtError(
              'handle sout request in video convert',
              error,
              'absent or unreadable path is the expected probe outcome',
            );
            return null;
          });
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
