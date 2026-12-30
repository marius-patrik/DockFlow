import { createHash } from 'node:crypto';
import { mkdir, readdir } from 'node:fs/promises';
import path from 'node:path';
import { normalizeDisplay } from '@dockflow/client/lib/normalize-display';
import { normalizeSnapshotOptions } from '@dockflow/client/lib/normalize-snapshot-options';
import { planFrameExtraction } from '@dockflow/client/lib/plan-frame-extraction';
import { snapshotExtension } from '@dockflow/client/lib/snapshot-extension';
import type { DisplayState } from '@dockflow/client/lib/video-display';
import type { SnapshotOptions } from '@dockflow/client/lib/video-snapshot';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { saveSnapshotToFolder } from './save-snapshot-to-folder';
import { CACHE_DIR, FFMPEG, run, type VideoSession } from './session-store';
import type { SnapshotResult } from './snapshot';
import { imageDimensions } from './snapshot-image-dimensions';
import { snapshotFilterArgs } from './snapshot-snapshot-filter-args';
import { takeSnapshot } from './take-snapshot';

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
