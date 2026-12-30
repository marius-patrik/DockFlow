/** Part 2 of 2 — split from ../video-disc.ts; entry re-exports all parts. */
import { randomUUID } from 'node:crypto';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import {
  buildAudioTrackArgs,
  buildCaptureArgs,
  buildDiscExtractArgs,
  CAPTURE_PROFILES,
  freedbDiscId,
  parseCueSheet,
  validateCaptureDevice,
} from '@dockflow/client/lib/video-disc';
import { dvdTitlePlan } from '@dockflow/client/lib/video-disc-navigation';
import { fireAndForget } from '@dockflow/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { getAuth } from '../auth';
import { decodeBase64WithCap } from '../decode-base64-with-cap';
import { fetchUpstream } from '../fetch-upstream';
import { hasHostAccess } from '../host-access';
import { hostProcedure, protectedProcedure } from '../procedure';
import { resolveWorkspacePath } from '../workspace-path';
import {
  CAPTURE_DIR,
  discNavigationModel,
  extractDvdTitle,
  extractPlaylist,
  FFMPEG,
  FFPROBE,
  guarded,
  inspectDisc,
  loadDiscNavigation,
  MAX_CAPTURES_PER_USER,
  run,
  runFfmpegOrThrow,
  slug,
  UPLOAD_CAP_BYTES,
} from './part-01';

export async function extractDiscTitle(
  abs: string,
  titleId: string,
  angle = 1,
): Promise<{ outputPath: string; title: string; angle: number }> {
  const nav = await loadDiscNavigation(abs);
  const { inspection } = nav.source;
  const title = inspection.titles.find((t) => t.id === titleId);
  if (!title) throw new TRPCError({ code: 'NOT_FOUND', message: `Unknown title ${titleId}` });
  if (!title.playable)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `${title.label} is structure only; play a stream/title instead`,
    });
  const usedAngle = Math.min(Math.max(1, Math.floor(angle) || 1), title.angleCount ?? 1);
  const playlistNav = nav.playlists.find((p) => p.titleId === titleId);
  const dvdPlan =
    inspection.kind === 'dvd' && nav.dvd
      ? dvdTitlePlan(
          nav.dvd.vmg,
          nav.dvd.vtsByNumber,
          Number(titleId.replace('title-', '')),
          usedAngle,
        )
      : null;
  const navigationExtraction = Boolean(playlistNav || (dvdPlan && dvdPlan.cells.length > 0));
  const outRel = `video-output/disc/${slug(inspection.label)}-${title.id}${navigationExtraction ? `-angle${usedAngle}` : ''}.${title.kind === 'audio-track' ? 'flac' : 'mkv'}`;
  const out = resolveWorkspacePath(outRel);
  await mkdir(path.dirname(out.abs), { recursive: true });
  if (await Bun.file(out.abs).exists())
    return { outputPath: outRel, title: title.label, angle: usedAngle };

  if (playlistNav) {
    await extractPlaylist(nav, playlistNav, usedAngle, out.abs);
    return { outputPath: outRel, title: title.label, angle: usedAngle };
  }
  if (dvdPlan && dvdPlan.cells.length > 0) {
    await extractDvdTitle(nav, title.files, dvdPlan, out.abs);
    return { outputPath: outRel, title: title.label, angle: usedAngle };
  }

  let args: string[];
  if (inspection.source === 'cue') {
    const sheet = parseCueSheet(await Bun.file(abs).text());
    const index = sheet.tracks.findIndex((t) => `track-${t.number}` === titleId);
    const track = sheet.tracks[index]!;
    const audioAbs = path.resolve(path.dirname(abs), sheet.file ?? '');
    if (!audioAbs.startsWith(path.dirname(abs) + path.sep))
      throw new TRPCError({ code: 'FORBIDDEN', message: 'CUE audio file escapes the disc folder' });
    let total: number | null = null;
    const probe = await run(
      [FFPROBE, '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', audioAbs],
      30_000,
    );
    if (probe.code === 0) total = Number(probe.stdout.trim()) || null;
    args = buildAudioTrackArgs(
      FFMPEG,
      audioAbs,
      track.startSec,
      sheet.tracks[index + 1]?.startSec ?? total,
      out.abs,
    );
  } else {
    const absFiles: string[] = [];
    for (const rel of title.files) absFiles.push(await nav.source.materialize(rel));
    args = buildDiscExtractArgs(FFMPEG, absFiles, out.abs);
  }
  await runFfmpegOrThrow(args, 'Title extraction');
  return { outputPath: outRel, title: title.label, angle: usedAngle };
}

// --------------------------------------------------------------- capture --

export interface CaptureSession {
  id: string;
  userId: string;
  kind: string;
  device: string;
  startedAt: number;
  proc: ReturnType<typeof Bun.spawn> | null;
  state: 'live' | 'stopped' | 'error';
  error: string | null;
}
export const captures = new Map<string, CaptureSession>();

export const publicCapture = (c: CaptureSession) => ({
  id: c.id,
  kind: c.kind,
  device: c.device,
  startedAt: c.startedAt,
  state: c.state,
  error: c.error,
  playlistUrl: `/api/video/capture/${c.id}/index.m3u8`,
});

export async function startCapture(
  userId: string,
  input: {
    kind: 'camera' | 'screen' | 'microphone';
    device: string;
    audioDevice?: string | undefined;
    profileId: string;
    durationSec: number | null;
  },
): Promise<ReturnType<typeof publicCapture>> {
  const platform = process.platform as 'linux' | 'darwin' | 'win32';
  const problem = validateCaptureDevice(input.kind, platform, input.device);
  if (problem)
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Invalid capture device: expected ${problem}`,
    });
  if (
    [...captures.values()].filter((c) => c.userId === userId && c.state === 'live').length >=
    MAX_CAPTURES_PER_USER
  )
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Capture session limit reached' });
  const profile = CAPTURE_PROFILES.find((p) => p.id === input.profileId) ?? CAPTURE_PROFILES[0]!;
  const id = randomUUID();
  const dir = path.join(CAPTURE_DIR, id);
  await mkdir(dir, { recursive: true });
  const args = buildCaptureArgs(FFMPEG, {
    kind: input.kind,
    platform,
    device: input.device,
    audioDevice: input.audioDevice,
    profile,
    durationSec: input.durationSec,
    playlistPath: path.join(dir, 'index.m3u8'),
  });
  const proc = Bun.spawn(args, { stdout: 'ignore', stderr: 'pipe' });
  const session: CaptureSession = {
    id,
    userId,
    kind: input.kind,
    device: input.device,
    startedAt: Date.now(),
    proc,
    state: 'live',
    error: null,
  };
  captures.set(id, session);
  fireAndForget(
    'profile in video disc',
    (async () => {
      const stderr = await new Response(proc.stderr).text();
      const code = await proc.exited;
      if (session.state === 'live') {
        session.state = code === 0 ? 'stopped' : 'error';
        if (code !== 0) session.error = stderr.slice(-400) || `ffmpeg exited ${code}`;
      }
    })(),
  );
  // Fail fast on a missing device: wait for the first segment or an
  // ffmpeg exit, whichever comes first (bounded; load varies).
  for (let i = 0; i < 50 && session.state === 'live'; i++) {
    if (await Bun.file(path.join(dir, 'index.m3u8')).exists()) break;
    await Bun.sleep(100);
  }
  if (session.state === 'error')
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: `Capture failed to start: ${session.error}`,
    });
  return publicCapture(session);
}

export async function stopCapture(
  userId: string,
  id: string,
): Promise<{ outputPath: string | null; state: string }> {
  const session = captures.get(id);
  if (!session || session.userId !== userId)
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Unknown capture session' });
  if (session.state === 'live') {
    session.state = 'stopped';
    session.proc?.kill('SIGINT');
    await Promise.race([session.proc?.exited, Bun.sleep(5000)]);
    session.proc?.kill();
  }
  const playlist = path.join(CAPTURE_DIR, id, 'index.m3u8');
  if (!(await Bun.file(playlist).exists())) return { outputPath: null, state: session.state };
  const outRel = `video-output/captures/capture-${id.slice(0, 8)}.${session.kind === 'microphone' ? 'm4a' : 'mp4'}`;
  const out = resolveWorkspacePath(outRel);
  await mkdir(path.dirname(out.abs), { recursive: true });
  const result = await run(
    [FFMPEG, '-hide_banner', '-loglevel', 'error', '-y', '-i', playlist, '-c', 'copy', out.abs],
    10 * 60_000,
  );
  return { outputPath: result.code === 0 ? outRel : null, state: session.state };
}

export async function handleCaptureRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/video/capture/')) return null;
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return Response.json({ error: 'unauthorized' }, { status: 401 });
  if (!(await hasHostAccess(session.user.id)))
    return Response.json({ error: 'host access required' }, { status: 403 });
  const parts = url.pathname.split('/').filter(Boolean);
  const capture = parts[3] ? captures.get(parts[3]) : undefined;
  if (!capture || capture.userId !== session.user.id)
    return Response.json({ error: 'unknown capture' }, { status: 404 });
  const name = parts[4] ?? 'index.m3u8';
  if (!/^(index\.m3u8|seg\d{5}\.ts)$/.test(name))
    return Response.json({ error: 'bad segment name' }, { status: 400 });
  const file = Bun.file(path.join(CAPTURE_DIR, capture.id, name));
  if (!(await file.exists())) return Response.json({ error: 'segment not ready' }, { status: 404 });
  return new Response(file, {
    headers: {
      'content-type': name.endsWith('.m3u8') ? 'application/vnd.apple.mpegurl' : 'video/mp2t',
      'cache-control': name.endsWith('.m3u8') ? 'no-cache' : 'private, max-age=60',
    },
  });
}

// ------------------------------------------------------------ procedures --

export const discPathInput = z.object({ path: z.string().min(1).max(1024) });

export const videoDiscProcedures = {
  discInspect: hostProcedure.input(discPathInput).mutation(async ({ input }) => {
    const { abs } = await guarded(input.path);
    return inspectDisc(abs);
  }),

  /** Full parsed navigation model (MPLS playlists / DVD IFO titles,
   * chapters, angles, streams, region) without extracting. */
  discNavigation: hostProcedure.input(discPathInput).mutation(async ({ input }) => {
    const { abs } = await guarded(input.path);
    return discNavigationModel(abs);
  }),

  /** Extract a title/track to one playable file, then open it normally.
   * Angle is 1-based for multi-angle playlists/DVD titles. */
  discExtractTitle: hostProcedure
    .input(
      discPathInput.extend({
        titleId: z.string().min(1).max(128),
        angle: z.number().int().min(1).max(9).default(1),
      }),
    )
    .mutation(async ({ input }) => {
      const { abs } = await guarded(input.path);
      return extractDiscTitle(abs, input.titleId, input.angle);
    }),

  /** freedb/CDDB lookup for a CUE image (disc id from track offsets). */
  audioCdLookup: hostProcedure.input(discPathInput).mutation(async ({ input }) => {
    const { abs } = await guarded(input.path);
    if (!/\.cue$/i.test(abs))
      throw new TRPCError({ code: 'BAD_REQUEST', message: 'Lookup needs a .cue sheet' });
    const sheet = parseCueSheet(await Bun.file(abs).text());
    const audioAbs = path.resolve(path.dirname(abs), sheet.file ?? '');
    if (!audioAbs.startsWith(path.dirname(abs) + path.sep))
      throw new TRPCError({ code: 'FORBIDDEN', message: 'CUE audio file escapes the disc folder' });
    const probe = await run(
      [FFPROBE, '-v', 'quiet', '-show_entries', 'format=duration', '-of', 'csv=p=0', audioAbs],
      30_000,
    );
    const totalSec = Number(probe.stdout.trim()) || 0;
    const starts = sheet.tracks.map((t) => t.startSec);
    const discId = freedbDiscId(starts, totalSec);
    const offsets = starts.map((s) => Math.round((s + 2) * 75)).join('+');
    const query = `cddb+query+${discId}+${starts.length}+${offsets}+${Math.round(totalSec + 2)}`;
    try {
      const response = await fetchUpstream(
        `https://gnudb.gnudb.org/~cddb/cddb.cgi?cmd=${query}&hello=dockflow+localhost+dockflow+1.0&proto=6`,
        { timeoutMs: 8000, maxBytes: 256 * 1024 },
      );
      const text = new TextDecoder().decode(response.body).slice(0, 4000);
      const first = text.split('\n')[0] ?? '';
      const matches = text
        .split('\n')
        .filter((line) => /^(200|210|211)\s/.test(line) || /^[a-z]+\s+[0-9a-f]{8}\s/.test(line))
        .map((line) => line.replace(/^\d+\s+/, '').trim())
        .filter(Boolean)
        .slice(0, 10);
      return { discId, status: first, matches, sheet };
    } catch (error) {
      return {
        discId,
        status: `freedb unreachable: ${error instanceof Error ? error.message : String(error)}`,
        matches: [] as string[],
        sheet,
      };
    }
  }),

  /** Physical drives + eject status (host/Tauri surface). */
  discDrives: hostProcedure.query(async () => {
    const drives: Array<{ device: string; present: boolean }> = [];
    if (process.platform === 'linux') {
      const dev = await readdir('/dev').catch((error: unknown) => {
        ignoreCaughtError(
          'disc drives in video disc',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return [] as string[];
      });
      for (const name of dev.filter((n) => /^sr\d+$/.test(n) || n === 'cdrom').sort())
        drives.push({ device: `/dev/${name}`, present: true });
    }
    return {
      platform: process.platform,
      drives,
      status:
        drives.length > 0
          ? 'Optical drive(s) visible to the server; disc folders/ISO images open through discInspect.'
          : 'No optical drive visible to the server (VM/host has none attached). Disc folders, ISO images and CUE sheets open through discInspect; physical-drive playback is a Tauri/host feature.',
    };
  }),

  discEject: hostProcedure
    .input(z.object({ device: z.string().max(32) }))
    .mutation(async ({ input }) => {
      if (!/^\/dev\/(sr\d+|cdrom)$/.test(input.device))
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Device must be /dev/srN or /dev/cdrom',
        });
      const result = await run(['eject', input.device], 30_000).catch((error: unknown) => {
        ignoreCaughtError(
          'disc eject in video disc',
          error,
          'eject failure is reported to the caller',
        );
        return null;
      });
      if (!result)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'eject command not available on this host',
        });
      if (result.code !== 0)
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: `Eject failed: ${result.stderr.slice(0, 200)}`,
        });
      return { ejected: input.device };
    }),

  captureDevices: hostProcedure.query(async () => {
    const platform = process.platform;
    const cameras: string[] = [];
    const audio: string[] = [];
    if (platform === 'linux') {
      const dev = await readdir('/dev').catch((error: unknown) => {
        ignoreCaughtError(
          'capture devices in video disc',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return [] as string[];
      });
      cameras.push(
        ...dev
          .filter((n) => /^video\d+$/.test(n))
          .sort()
          .map((n) => `/dev/${n}`),
      );
      const snd = await readdir('/dev/snd').catch((error: unknown) => {
        ignoreCaughtError(
          'capture devices in video disc',
          error,
          'absent or unreadable path is the expected probe outcome',
        );
        return [] as string[];
      });
      audio.push(
        ...snd
          .filter((n) => /^pcmC\d+D\d+c$/.test(n))
          .sort()
          .map((n) => `hw:${n.slice(4, 5)}`),
      );
      if (audio.length) audio.unshift('default');
    }
    return {
      platform,
      cameras,
      audioDevices: audio,
      profiles: CAPTURE_PROFILES,
      status:
        platform === 'linux' && cameras.length === 0
          ? 'No V4L2 camera on the server (VM). Browser camera/screen/microphone capture works from the panel; server capture activates on a host with devices (x11grab screen needs an X display).'
          : 'Server capture devices listed; browser camera/screen/microphone capture also works from the panel.',
    };
  }),

  captureStart: hostProcedure
    .input(
      z.object({
        kind: z.enum(['camera', 'screen', 'microphone']),
        device: z.string().max(96).default(''),
        audioDevice: z.string().max(96).optional(),
        profileId: z.string().max(32).default('720p30'),
        durationSec: z
          .number()
          .int()
          .min(1)
          .max(4 * 3600)
          .nullable()
          .default(null),
      }),
    )
    .mutation(({ ctx, input }) => startCapture(ctx.session.user.id, input)),

  captureStop: hostProcedure
    .input(z.object({ id: z.string().uuid() }))
    .mutation(({ ctx, input }) => stopCapture(ctx.session.user.id, input.id)),

  captureSessions: protectedProcedure.query(({ ctx }) =>
    [...captures.values()].filter((c) => c.userId === ctx.session.user.id).map(publicCapture),
  ),

  /** Browser capture (camera/screen/mic via getUserMedia in the panel)
   * uploads its recording; the server stores it as a library-playable
   * file. Input capture is client device access, processing/storage
   * stays server-side. */
  captureUpload: hostProcedure
    .input(
      z.object({
        kind: z.enum(['camera', 'screen', 'microphone']),
        mimeType: z.string().max(128),
        dataBase64: z.string().min(1),
      }),
    )
    .mutation(async ({ input }) => {
      const ext = /mp4/.test(input.mimeType) ? 'mp4' : /ogg/.test(input.mimeType) ? 'ogg' : 'webm';
      const buffer = decodeBase64WithCap(input.dataBase64, UPLOAD_CAP_BYTES);
      const outRel = `video-output/captures/${input.kind}-${new Date().toISOString().replace(/[:.]/g, '-')}.${ext}`;
      const out = resolveWorkspacePath(outRel);
      await mkdir(path.dirname(out.abs), { recursive: true });
      await Bun.write(out.abs, buffer);
      return { outputPath: outRel, sizeBytes: buffer.length };
    }),
};
