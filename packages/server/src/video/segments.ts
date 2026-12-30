/** ffmpeg HLS segment generation (split from ../video.ts). */
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { audioFilterChain } from '@dockflow/client/lib/audio-filter-chain';
import { audioOutputChannels } from '@dockflow/client/lib/audio-output-channels';
import { normalizeAudioEffects } from '@dockflow/client/lib/normalize-audio-effects';
import { replayGainDbFor } from '@dockflow/client/lib/replay-gain-db-for';
import { TRPCError } from '@trpc/server';
import { audioDelayFilter } from './audio-delay-filter';
import { isBitmapSubtitle } from './is-bitmap-subtitle';
import { CACHE_DIR, FFMPEG, run, segmentJobs, type VideoSession } from './session-store';
import { videoFilterGraph } from './video-filter-graph';
import { DEFAULT_VIDEO_OPTIONS, type Rendition } from './video-types';

function selectedAudio(session: VideoSession) {
  if (session.options.audioStream === -1) return undefined;
  const audios = session.probe.streams.filter((s) => s.kind === 'audio');
  return (
    audios.find((s) => s.index === session.options.audioStream) ??
    audios.find((s) => s.isDefault) ??
    audios[0]
  );
}
function ffmpegArgs(
  session: VideoSession,
  outDir: string,
  rendition: Rendition | null = null,
): string[] {
  const probe = session.probe;
  const video = probe.streams.find((s) => s.kind === 'video');
  const audio = selectedAudio(session);
  const args = [FFMPEG, '-hide_banner', '-loglevel', 'error', '-i', session.absPath];
  const burn = session.options.burnSubtitle;
  const burnStream = burn !== null ? probe.streams.find((s) => s.index === burn) : undefined;
  const reencode = session.pipeline === 'transcode' || session.pipeline === 'burn-in';
  if (reencode && video) {
    const extra: string[] = [];
    if (burnStream && !isBitmapSubtitle(burnStream.codec)) {
      const esc = session.absPath.replace(/\\/g, '\\\\').replace(/:/g, '\\:').replace(/'/g, "\\'");
      extra.push(
        `subtitles='${esc}':si=${probe.streams.filter((s) => s.kind === 'subtitle').findIndex((s) => s.index === burn)}`,
      );
    }
    const bitmapBurn = burnStream && isBitmapSubtitle(burnStream.codec);
    const built = videoFilterGraph(
      session.options,
      rendition,
      `0:${video.index}`,
      session.logoAbsPath ?? null,
      extra,
      bitmapBurn ? 'preburn' : 'vout',
    );
    if (bitmapBurn) {
      const graph =
        'vf' in built
          ? `[0:${video.index}]${built.vf}[preburn];[preburn][0:${burn}]overlay[vout]`
          : `${built.complex};[preburn][0:${burn}]overlay[vout]`;
      args.push('-filter_complex', graph, '-map', '[vout]');
    } else if ('complex' in built) {
      args.push('-filter_complex', built.complex, '-map', '[vout]');
    } else {
      args.push('-vf', built.vf, '-map', `0:${video.index}`);
    }
  } else if (video) args.push('-map', `0:${video.index}`);
  if (audio) args.push('-map', `0:${audio.index}`);
  if (reencode) {
    args.push('-c:v', 'libx264', '-preset', 'veryfast', '-crf', '20');
    if (rendition)
      args.push(
        '-maxrate',
        String(rendition.videoBitrate),
        '-bufsize',
        String(rendition.videoBitrate * 2),
      );
    args.push('-g', '120', '-keyint_min', '120', '-sc_threshold', '0');
  } else {
    args.push('-c:v', 'copy');
  }
  if (audio) {
    const audioEffects = normalizeAudioEffects(session.options.audio);
    const chain = audioFilterChain(audioEffects, {
      channels: audio.channels,
      replayGainDb: replayGainDbFor(
        probe.tags,
        audioEffects.replayGainMode,
        audioEffects.replayGainPreventClipping,
      ),
    });
    const delayFilter = audioDelayFilter(session.options.audioDelayMs ?? 0);
    const combined = [chain, delayFilter].filter(Boolean).join(',');
    if (combined) args.push('-af', combined);
    if (
      !combined &&
      session.pipeline === 'remux' &&
      (audio.codec === 'aac' || audio.codec === 'mp3')
    ) {
      args.push('-c:a', 'copy');
    } else {
      args.push(
        '-c:a',
        'aac',
        '-b:a',
        String(rendition?.audioBitrate ?? 192_000),
        '-ac',
        String(audioOutputChannels(audioEffects)),
      );
      if (audioEffects.resampleRate > 0 && !audioEffects.bypassAll)
        args.push('-ar', String(audioEffects.resampleRate));
    }
  }
  args.push(
    '-f',
    'hls',
    '-hls_time',
    '6',
    '-hls_segment_type',
    'fmp4',
    '-hls_flags',
    'independent_segments',
    '-hls_segment_filename',
    path.join(outDir, 'seg%05d.m4s'),
    '-hls_fmp4_init_filename',
    'init.mp4',
    path.join(outDir, 'index.m3u8'),
  );
  return args;
}

/** Start (or join) segment jobs; resolves when playable. Transcode/burn-in
 * produce an ABR ladder + master playlist; remux/audio single variant. */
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
            const result = await run(ffmpegArgs(session, dir, rendition), 6 * 60 * 60 * 1000);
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
        await Bun.write(path.join(outDir, 'master.m3u8'), `${master}\n`);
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
        await Bun.write(path.join(outDir, 'master.m3u8'), `${master}\n`);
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
