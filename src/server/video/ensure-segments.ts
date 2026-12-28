import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { TRPCError } from '@trpc/server';
import { ffmpegArgs } from './ffmpeg-args';
import { runVideoCommand } from './run-video-command';
import { CACHE_DIR } from './video-constants';
import { segmentJobs, type VideoSession } from './video-session-state';
import { DEFAULT_VIDEO_OPTIONS } from './video-types';

export async function ensureSegments(session: VideoSession): Promise<string> {
  const outDir = path.join(CACHE_DIR, session.cacheKey);
  await mkdir(outDir, { recursive: true });
  session.renditions ??= [];
  session.options ??= DEFAULT_VIDEO_OPTIONS;
  const multi = session.renditions.length > 1;
  const firstDir = multi ? path.join(outDir, session.renditions[0]!.id) : outDir;
  if (await Bun.file(path.join(outDir, '.complete')).exists()) return outDir;
  let job = segmentJobs.get(session.cacheKey);
  if (!job) {
    job = (async () => {
      const variants = multi ? session.renditions : [null];
      // Two encoder slots: renditions run in pairs, not all at once.
      for (let i = 0; i < variants.length; i += 2) {
        await Promise.all(
          variants.slice(i, i + 2).map(async (rendition) => {
            const dir = rendition && multi ? path.join(outDir, rendition.id) : outDir;
            await mkdir(dir, { recursive: true });
            const result = await runVideoCommand(
              ffmpegArgs(session, dir, rendition),
              6 * 60 * 60 * 1000,
            );
            if (result.code !== 0)
              throw new Error(`ffmpeg segmenting failed: ${result.stderr.slice(0, 500)}`);
          }),
        );
      }
      if (multi) {
        const master = [
          '#EXTM3U',
          '#EXT-X-VERSION:7',
          ...session.renditions.flatMap((r) => [
            `#EXT-X-STREAM-INF:BANDWIDTH=${r.videoBitrate + r.audioBitrate},RESOLUTION=${r.width}x${r.height},CODECS="avc1.640028,mp4a.40.2"`,
            `${r.id}/index.m3u8`,
          ]),
        ].join('\n');
        await Bun.write(path.join(outDir, 'master.m3u8'), master + '\n');
      }
      await Bun.write(path.join(outDir, '.complete'), new Date().toISOString());
    })();
    segmentJobs.set(session.cacheKey, job);
    job.catch(() => segmentJobs.delete(session.cacheKey));
  }
  for (let attempt = 0; attempt < 900; attempt++) {
    if (
      (await Bun.file(path.join(firstDir, 'index.m3u8')).exists()) &&
      (await Bun.file(path.join(firstDir, 'seg00000.m4s')).exists()) &&
      (!multi || (await Bun.file(path.join(outDir, 'master.m3u8')).exists()) || attempt > 50)
    ) {
      if (multi && !(await Bun.file(path.join(outDir, 'master.m3u8')).exists())) {
        const master = [
          '#EXTM3U',
          '#EXT-X-VERSION:7',
          ...session.renditions.flatMap((r) => [
            `#EXT-X-STREAM-INF:BANDWIDTH=${r.videoBitrate + r.audioBitrate},RESOLUTION=${r.width}x${r.height},CODECS="avc1.640028,mp4a.40.2"`,
            `${r.id}/index.m3u8`,
          ]),
        ].join('\n');
        await Bun.write(path.join(outDir, 'master.m3u8'), master + '\n');
      }
      return outDir;
    }
    await Bun.sleep(200);
  }
  throw new TRPCError({
    code: 'INTERNAL_SERVER_ERROR',
    message: 'Segmenting did not produce a playable playlist',
  });
}
