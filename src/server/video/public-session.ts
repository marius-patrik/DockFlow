import path from 'node:path';
import { isBitmapSubtitle } from './is-bitmap-subtitle';
import type { VideoSession } from './video-session-state';

export function publicSession(session: VideoSession) {
  const subtitles = session.probe.streams
    .filter((s) => s.kind === 'subtitle')
    .map((s) => ({
      index: s.index,
      codec: s.codec,
      language: s.language,
      title: s.title,
      isDefault: s.isDefault,
      isForced: s.isForced,
      ass: s.codec === 'ass' || s.codec === 'ssa',
      bitmap: isBitmapSubtitle(s.codec),
      vttUrl: `/api/video/sub/${session.id}/${s.index}.vtt`,
      assUrl:
        s.codec === 'ass' || s.codec === 'ssa'
          ? `/api/video/sub/${session.id}/${s.index}.ass`
          : null,
    }));
  return {
    id: session.id,
    path: session.relPath,
    title: session.probe.tags.title ?? path.basename(session.relPath),
    probe: session.probe,
    pipeline: session.pipeline,
    reason: session.reason,
    manifestUrl:
      session.pipeline === 'direct'
        ? null
        : `/api/video/hls/${session.id}/${session.renditions.length > 1 ? 'master.m3u8' : 'index.m3u8'}`,
    renditions: session.renditions,
    options: session.options,
    audioTracks: session.probe.streams
      .filter((s) => s.kind === 'audio')
      .map((s) => ({
        index: s.index,
        codec: s.codec,
        language: s.language,
        title: s.title,
        channels: s.channels,
        isDefault: s.isDefault,
      })),
    chapters: session.probe.chapters,
    streamUrl: session.pipeline === 'direct' ? `/api/video/stream/${session.id}` : null,
    subtitles,
    subtitleFonts: session.probe.streams
      .filter((s) => s.kind === 'attachment')
      .map((s) => ({
        index: s.index,
        codec: s.codec,
        title: s.title,
        url: `/api/video/font/${session.id}/${s.index}`,
      })),
    positionSec: session.positionSec,
  };
}
