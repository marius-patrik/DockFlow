import { createHash } from 'node:crypto';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { type DisplayState, normalizeDisplay } from '../../lib/video-display';
import { normalizeSnapshotOptions, snapshotExtension } from '../../lib/video-snapshot';
import { runVideoCommand } from './run-video-command';
import { snapshotFilterArgs } from './snapshot-filter-args';
import type { SnapshotRequest } from './snapshot-types';
import { CACHE_DIR, FFMPEG } from './video-constants';
import type { VideoSession } from './video-session-state';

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
    const result = await runVideoCommand(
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
