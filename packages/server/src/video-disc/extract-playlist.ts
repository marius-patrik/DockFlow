import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { mplsPlaybackPlan } from '@dockflow/client/lib/video-disc-navigation';
import { CAPTURE_DIR, type DiscNavigation, FFMPEG, type PlaylistNav } from './disc-source-types';
import { runFfmpegOrThrow } from './run-ffmpeg-or-throw';
import { slug } from './slug';

/** Blu-ray playlist extraction: trim each segment (stream copy) in
 * authored order for the chosen angle, then concatenate. */
export async function extractPlaylist(
  nav: DiscNavigation,
  playlistNav: PlaylistNav,
  angle: number,
  outAbs: string,
): Promise<void> {
  const plan = mplsPlaybackPlan(playlistNav.playlist, angle);
  const workDir = path.join(
    CAPTURE_DIR,
    'playlist-extract',
    `${slug(nav.source.inspection.label)}-${playlistNav.titleId}-a${angle}`,
  );
  await mkdir(workDir, { recursive: true });
  const segmentFiles: string[] = [];
  for (const [i, segment] of plan.entries()) {
    const clipAbs = await nav.source.materialize(segment.clipFile);
    const segmentOut = path.join(workDir, `seg-${String(i).padStart(3, '0')}.mkv`);
    if (!(await Bun.file(segmentOut).exists())) {
      await runFfmpegOrThrow(
        [
          FFMPEG,
          '-hide_banner',
          '-loglevel',
          'error',
          '-y',
          '-i',
          clipAbs,
          '-ss',
          segment.inSec.toFixed(3),
          '-to',
          segment.outSec.toFixed(3),
          '-map',
          '0',
          '-c',
          'copy',
          '-avoid_negative_ts',
          'make_zero',
          segmentOut,
        ],
        `Playlist segment ${i + 1} extraction`,
      );
    }
    segmentFiles.push(segmentOut);
  }
  if (segmentFiles.length === 1) {
    await runFfmpegOrThrow(
      [
        FFMPEG,
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-i',
        segmentFiles[0]!,
        '-map',
        '0',
        '-c',
        'copy',
        outAbs,
      ],
      'Playlist extraction',
    );
    return;
  }
  const listPath = path.join(workDir, 'concat.txt');
  await Bun.write(
    listPath,
    segmentFiles.map((f) => `file '${f.replace(/'/g, "'\\''")}'`).join('\n'),
  );
  await runFfmpegOrThrow(
    [
      FFMPEG,
      '-hide_banner',
      '-loglevel',
      'error',
      '-y',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      listPath,
      '-map',
      '0',
      '-c',
      'copy',
      outAbs,
    ],
    'Playlist concatenation',
  );
}
