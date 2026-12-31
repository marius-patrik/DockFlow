import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { freedbDiscId } from '@dockflow/client/lib/freedb-disc-id';
import { CAPTURE_PROFILES } from '@dockflow/client/lib/video-disc';
import { parseCueSheet } from '@dockflow/client/lib/video-disc-parse-cue-sheet';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { decodeBase64WithCap } from '../decode-base64-with-cap';
import { fetchUpstream } from '../fetch-upstream';
import { hostProcedure, protectedProcedure } from '../procedure';
import { resolveWorkspacePath } from '../resolve-workspace-path';
import { discNavigationModel } from './disc-navigation-model';
import { FFPROBE, UPLOAD_CAP_BYTES } from './disc-source-types';
import { extractDiscTitle } from './extract-disc-title';
import { guarded } from './guarded';
import { inspectDisc } from './inspect-disc';
import { publicCapture } from './public-capture';
import { run } from './run';
import { startCapture } from './start-capture';
import { stopCapture } from './stop-capture';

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
