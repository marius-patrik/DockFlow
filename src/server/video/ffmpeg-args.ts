import path from 'node:path';
import {
  audioFilterChain,
  audioOutputChannels,
  normalizeAudioEffects,
  replayGainDbFor,
} from '../../lib/video-audio';
import { audioDelayFilter } from './audio-delay-filter';
import { isBitmapSubtitle } from './is-bitmap-subtitle';
import { selectedAudio } from './selected-audio';
import { FFMPEG } from './video-constants';
import { videoFilterGraph } from './video-filter-graph';
import type { VideoSession } from './video-session-state';
import type { Rendition } from './video-types';

export function ffmpegArgs(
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
