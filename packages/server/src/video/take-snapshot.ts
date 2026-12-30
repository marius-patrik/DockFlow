import path from 'node:path';
import { normalizeSnapshotOptions } from '@dockflow/client/lib/normalize-snapshot-options';
import type { DisplayState } from '@dockflow/client/lib/video-display';
import type { SnapshotOptions } from '@dockflow/client/lib/video-snapshot';
import { saveSnapshotToFolder } from './save-snapshot-to-folder';
import { CACHE_DIR, type VideoSession } from './session-store';
import type { SnapshotResult } from './snapshot';
import { snapshotFrame } from './snapshot-frame';
import { imageDimensions } from './snapshot-image-dimensions';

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
