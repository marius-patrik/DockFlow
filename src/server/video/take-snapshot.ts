import path from 'node:path';
import type { DisplayState } from '../../lib/video-display';
import { normalizeSnapshotOptions, type SnapshotOptions } from '../../lib/video-snapshot';
import { imageDimensions } from './image-dimensions';
import { saveSnapshotToFolder } from './save-snapshot-to-folder';
import { snapshotFrame } from './snapshot-frame';
import type { SnapshotResult } from './snapshot-types';
import { CACHE_DIR } from './video-constants';
import type { VideoSession } from './video-session-state';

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
