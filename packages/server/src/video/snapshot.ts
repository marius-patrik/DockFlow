/** Snapshot, frame extraction and storyboard (split from ../video.ts). */
import { createHash } from 'node:crypto';
import { copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_EFFECTS,
  type DisplayState,
  geometryFilters,
  normalizeDisplay,
} from '@dockflow/client/lib/video-display';
import {
  normalizeSnapshotOptions,
  planFrameExtraction,
  type SnapshotOptions,
  sequentialSnapshotName,
  snapshotDimensions,
  snapshotExtension,
} from '@dockflow/client/lib/video-snapshot';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { assertWorkspacePathAllowed, resolveWorkspacePath } from '../workspace-path';
import { videoFilterGraph } from './filter-chain';
import { isBitmapSubtitle } from './is-bitmap-subtitle';
import { CACHE_DIR, FFMPEG, FFPROBE, run, type VideoSession } from './session-store';
import type { VideoOptions } from './video-types';

export interface SnapshotRequest {
  options?: Partial<SnapshotOptions>;
  /** Active subtitle stream index to burn when includeSubtitles. */
  subtitleIndex?: number | null;
}

export interface SnapshotResult {
  name: string;
  fileName: string;
  positionSec: number;
  format: SnapshotOptions['format'];
  width: number | null;
  height: number | null;
  bytes: number;
  savedPath: string | null;
}

function subtitleBurnFilter(session: VideoSession, subtitleIndex: number | null): string | null {
  if (subtitleIndex === null) return null;
  const stream = session.probe.streams.find((s) => s.index === subtitleIndex);
  if (stream?.kind !== 'subtitle' || isBitmapSubtitle(stream.codec)) return null;
  const esc = session.absPath.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
  const si = session.probe.streams
    .filter((s) => s.kind === 'subtitle')
    .findIndex((s) => s.index === subtitleIndex);
  return `subtitles='${esc}':si=${si}`;
}

/** Filter args for one snapshot frame honouring the §18 toggles. */
function snapshotFilterArgs(
  session: VideoSession,
  display: DisplayState,
  options: SnapshotOptions,
  subtitleIndex: number | null,
): string[] {
  const video = session.probe.streams.find((s) => s.kind === 'video');
  const videoIndex = video?.index ?? 0;
  const effectiveOptions: VideoOptions = options.includeAdjustments
    ? session.options
    : {
        ...session.options,
        adjustments: { brightness: 0, contrast: 1, saturation: 1, gamma: 1, hue: 0 },
        effects: DEFAULT_EFFECTS,
        deinterlace: 'off',
      };
  const extra: string[] = [];
  if (options.includeCrop) extra.push(...geometryFilters(display));
  const burn = options.includeSubtitles ? subtitleBurnFilter(session, subtitleIndex) : null;
  if (burn) extra.push(burn);
  const dims = snapshotDimensions(video?.width ?? 1280, video?.height ?? 720, options);
  if (dims.scaleFilter) extra.push(dims.scaleFilter);
  const bitmapBurn =
    options.includeSubtitles &&
    subtitleIndex !== null &&
    isBitmapSubtitle(session.probe.streams.find((s) => s.index === subtitleIndex)?.codec ?? '');
  const built = videoFilterGraph(
    effectiveOptions,
    null,
    `0:${videoIndex}`,
    options.includeAdjustments ? (session.logoAbsPath ?? null) : null,
    extra,
    bitmapBurn ? 'preburn' : 'vout',
  );
  // JPEG needs full-range YUV; limited-range yuv420p trips mjpeg
  // strict compliance on some frames (burst at t=0).
  const finalFormat = options.format === 'jpeg' ? 'format=yuvj420p' : 'format=rgb24';
  if (bitmapBurn) {
    const graph =
      'vf' in built
        ? `[0:${videoIndex}]${built.vf}[preburn];[preburn][0:${subtitleIndex}]overlay,${finalFormat}[vout]`
        : `${built.complex};[preburn][0:${subtitleIndex}]overlay,${finalFormat}[vout]`;
    return ['-filter_complex', graph, '-map', '[vout]'];
  }
  return 'complex' in built
    ? ['-filter_complex', `${built.complex};[vout]${finalFormat}[snapout]`, '-map', '[snapout]']
    : ['-vf', `${built.vf},${finalFormat}`, '-map', `0:${videoIndex}`];
}

async function imageDimensions(
  file: string,
): Promise<{ width: number | null; height: number | null; bytes: number }> {
  const [info, probe] = await Promise.all([
    stat(file),
    run(
      [
        FFPROBE,
        '-v',
        'quiet',
        '-print_format',
        'json',
        '-show_streams',
        '-select_streams',
        'v:0',
        file,
      ],
      15_000,
    ),
  ]);
  let width: number | null = null;
  let height: number | null = null;
  try {
    const parsed = JSON.parse(probe.stdout) as {
      streams?: Array<{ width?: number; height?: number }>;
    };
    width = parsed.streams?.[0]?.width ?? null;
    height = parsed.streams?.[0]?.height ?? null;
  } catch {
    // Dimensions are a readout; bytes still report.
  }
  return { width, height, bytes: info.size };
}

export async function snapshotFrame(
  session: VideoSession,
  positionSec: number,
  displayOverride?: DisplayState,
  format: 'jpeg' | 'png' = 'jpeg',
  request: SnapshotRequest = {},
): Promise<string> {
  const options = normalizeSnapshotOptions({ ...request.options, format });
  const dir = path.join(CACHE_DIR, session.cacheKey, 'snapshots');
  await mkdir(dir, { recursive: true });
  const display = normalizeDisplay(displayOverride ?? session.options.display);
  const stateHash = createHash('sha256')
    .update(
      JSON.stringify({
        display: options.includeCrop ? display : null,
        effects: options.includeAdjustments ? session.options.effects : null,
        adjustments: options.includeAdjustments ? session.options.adjustments : null,
        options,
        subtitleIndex: options.includeSubtitles ? (request.subtitleIndex ?? null) : null,
      }),
    )
    .digest('hex')
    .slice(0, 8);
  const name = `snap-${Math.round(positionSec * 1000)}-${stateHash}.${snapshotExtension(options.format)}`;
  const file = path.join(dir, name);
  if (!(await Bun.file(file).exists())) {
    const result = await run(
      [
        FFMPEG,
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        // copyts keeps source timestamps so a burned subtitle cue
        // matches the frame at the seek position.
        ...(options.includeSubtitles ? ['-copyts'] : []),
        '-ss',
        String(positionSec),
        '-i',
        session.absPath,
        '-frames:v',
        '1',
        ...snapshotFilterArgs(session, display, options, request.subtitleIndex ?? null),
        ...(options.format === 'png' ? [] : ['-q:v', '2']),
        file,
      ],
      60_000,
    );
    if (result.code !== 0 || !(await Bun.file(file).exists()))
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: `snapshot failed: ${result.stderr.slice(0, 300) || 'no frame at that position'}`,
      });
  }
  return name;
}

/**
 * Save a rendered snapshot into a workspace folder with sequential
 * naming (never overwrites). Directory is workspace-relative and
 * goes through the shared path guard; empty directory = no save.
 */
export async function saveSnapshotToFolder(
  session: VideoSession,
  cacheName: string,
  input: {
    directory: string;
    pattern: string;
    title: string;
    positionSec: number;
    format: 'jpeg' | 'png';
  },
): Promise<{ savedPath: string; fileName: string } | null> {
  const directory = input.directory.trim();
  if (!directory) return null;
  const resolved = resolveWorkspacePath(directory);
  await assertWorkspacePathAllowed(resolved.abs);
  await mkdir(resolved.abs, { recursive: true });
  await assertWorkspacePathAllowed(resolved.abs);
  const existing = await readdir(resolved.abs).catch((error: unknown) => {
    ignoreCaughtError(
      'save snapshot to folder in snapshot',
      error,
      'absent or unreadable path is the expected probe outcome',
    );
    return [] as string[];
  });
  const fileName = sequentialSnapshotName(
    input.pattern || '{title}-{time}s',
    { title: input.title, positionSec: input.positionSec },
    input.format,
    existing,
  );
  const target = path.join(resolved.abs, fileName);
  await assertWorkspacePathAllowed(target);
  await copyFile(path.join(CACHE_DIR, session.cacheKey, 'snapshots', cacheName), target);
  return { savedPath: `${resolved.rel}/${fileName}`, fileName };
}

export async function takeSnapshot(
  session: VideoSession,
  input: {
    positionSec: number;
    display?: DisplayState | undefined;
    options?: Partial<SnapshotOptions> | undefined;
    subtitleIndex?: number | null | undefined;
    directory?: string | undefined;
    pattern?: string | undefined;
    title?: string | undefined;
  },
): Promise<SnapshotResult> {
  const options = normalizeSnapshotOptions(input.options);
  const name = await snapshotFrame(session, input.positionSec, input.display, options.format, {
    options,
    subtitleIndex: input.subtitleIndex ?? null,
  });
  const file = path.join(CACHE_DIR, session.cacheKey, 'snapshots', name);
  const dims = await imageDimensions(file);
  const saved = await saveSnapshotToFolder(session, name, {
    directory: input.directory ?? '',
    pattern: input.pattern ?? '{title}-{time}s',
    title: input.title ?? path.basename(session.relPath),
    positionSec: input.positionSec,
    format: options.format,
  });
  return {
    name,
    fileName: saved?.fileName ?? name,
    positionSec: input.positionSec,
    format: options.format,
    width: dims.width,
    height: dims.height,
    bytes: dims.bytes,
    savedPath: saved?.savedPath ?? null,
  };
}

/**
 * Burst / every-N-seconds / scene-change frame extraction (§18).
 * Burst and interval render planned timestamps through the same
 * snapshot path; scene mode runs one ffmpeg scene-detection pass.
 */
export async function extractFrames(
  session: VideoSession,
  input: {
    mode: 'burst' | 'interval' | 'scene';
    startSec?: number | undefined;
    endSec?: number | null | undefined;
    count?: number | undefined;
    intervalSec?: number | undefined;
    sceneThreshold?: number | undefined;
    display?: DisplayState | undefined;
    options?: Partial<SnapshotOptions> | undefined;
    subtitleIndex?: number | null | undefined;
    directory?: string | undefined;
    pattern?: string | undefined;
    title?: string | undefined;
  },
): Promise<{ mode: string; frames: SnapshotResult[] }> {
  const options = normalizeSnapshotOptions(input.options);
  const plan = planFrameExtraction({
    mode: input.mode,
    startSec: input.startSec,
    endSec: input.endSec,
    durationSec: session.probe.durationSec,
    count: input.count,
    intervalSec: input.intervalSec,
    sceneThreshold: input.sceneThreshold,
  });
  if (plan.mode !== 'scene') {
    const frames: SnapshotResult[] = [];
    for (const positionSec of plan.positionsSec) {
      frames.push(await takeSnapshot(session, { ...input, positionSec, options }));
    }
    return { mode: plan.mode, frames };
  }
  const dir = path.join(CACHE_DIR, session.cacheKey, 'snapshots');
  await mkdir(dir, { recursive: true });
  const display = normalizeDisplay(input.display ?? session.options.display);
  const start = Math.max(0, input.startSec ?? 0);
  const end = input.endSec ?? session.probe.durationSec ?? start + 60;
  const hash = createHash('sha256')
    .update(JSON.stringify({ start, end, plan, options }))
    .digest('hex')
    .slice(0, 8);
  const prefix = `scene-${hash}-`;
  const existing = (
    await readdir(dir).catch((error: unknown) => {
      ignoreCaughtError(
        'extract frames in snapshot',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return [] as string[];
    })
  )
    .filter((name) => name.startsWith(prefix))
    .sort();
  let positions: Array<number | null> = existing.map(() => null);
  if (existing.length === 0) {
    const filterArgs = snapshotFilterArgs(session, display, options, input.subtitleIndex ?? null);
    // Append scene selection + showinfo to whichever graph form came back.
    const scene = `select='eq(n,0)+gt(scene,${plan.sceneThreshold})',showinfo`;
    const args =
      filterArgs[0] === '-filter_complex'
        ? [
            '-filter_complex',
            `${filterArgs[1]};${filterArgs[3] ?? '[vout]'}${scene}[sceneout]`,
            '-map',
            '[sceneout]',
          ]
        : ['-vf', `${scene},${filterArgs[1]}`, '-map', filterArgs[3] ?? '0:v:0'];
    const result = await run(
      [
        FFMPEG,
        '-hide_banner',
        '-loglevel',
        'info',
        '-y',
        '-ss',
        String(start),
        '-i',
        session.absPath,
        '-t',
        String(Math.max(0.1, end - start)),
        ...args,
        '-fps_mode',
        'vfr',
        '-frames:v',
        String(plan.maxFrames),
        ...(options.format === 'png' ? [] : ['-q:v', '2']),
        path.join(dir, `${prefix}%03d.${snapshotExtension(options.format)}`),
      ],
      300_000,
    );
    if (result.code !== 0)
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: `scene extraction failed: ${result.stderr.slice(-300)}`,
      });
    positions = [...result.stderr.matchAll(/pts_time:([0-9.]+)/g)].map(
      (match) => start + Number(match[1]),
    );
  }
  const names = (
    await readdir(dir).catch((error: unknown) => {
      ignoreCaughtError(
        'existing in snapshot',
        error,
        'absent or unreadable path is the expected probe outcome',
      );
      return [] as string[];
    })
  )
    .filter((name) => name.startsWith(prefix))
    .sort()
    .slice(0, plan.maxFrames);
  const frames: SnapshotResult[] = [];
  for (const [index, name] of names.entries()) {
    const dims = await imageDimensions(path.join(dir, name));
    const positionSec = positions[index] ?? start;
    const saved = await saveSnapshotToFolder(session, name, {
      directory: input.directory ?? '',
      pattern: input.pattern ?? '{title}-{time}s',
      title: input.title ?? path.basename(session.relPath),
      positionSec,
      format: options.format,
    });
    frames.push({
      name,
      fileName: saved?.fileName ?? name,
      positionSec,
      format: options.format,
      width: dims.width,
      height: dims.height,
      bytes: dims.bytes,
      savedPath: saved?.savedPath ?? null,
    });
  }
  return { mode: plan.mode, frames };
}

export async function storyboard(
  session: VideoSession,
): Promise<{ intervalSec: number; count: number }> {
  const duration = session.probe.durationSec ?? 0;
  const intervalSec = Math.max(5, Math.ceil(duration / 60 / 5) * 5 || 5);
  const count = Math.max(1, Math.min(60, Math.ceil(duration / intervalSec)));
  const dir = path.join(CACHE_DIR, session.cacheKey, 'storyboard');
  await mkdir(dir, { recursive: true });
  if (!(await Bun.file(path.join(dir, '.complete')).exists())) {
    const result = await run(
      [
        FFMPEG,
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        session.absPath,
        '-vf',
        `fps=1/${intervalSec},scale=160:-2`,
        '-frames:v',
        String(count),
        path.join(dir, 'sb%03d.jpg'),
      ],
      300_000,
    );
    if (result.code !== 0)
      throw new TRPCError({
        code: 'INTERNAL_SERVER_ERROR',
        message: `storyboard failed: ${result.stderr.slice(0, 300)}`,
      });
    await Bun.write(path.join(dir, '.complete'), 'ok');
  }
  return { intervalSec, count };
}
