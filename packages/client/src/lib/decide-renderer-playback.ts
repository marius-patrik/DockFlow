import { rendererProfileById } from './renderer-profile-by-id';
import {
  DIRECT_VIDEO_CODECS,
  RENDERER_PROFILES,
  type RendererDecision,
  type RendererSource,
  type SinkProtocol,
} from './video-cast';

/**
 * Direct play when the renderer's sink list accepts the source mime
 * and the codec is a television codec; otherwise the smallest ladder
 * rung that fits the source height. An explicit profile always wins.
 */
export function decideRendererPlayback(
  source: RendererSource,
  sink: SinkProtocol[],
  requested: string,
): RendererDecision {
  if (requested !== 'auto') {
    const profile = rendererProfileById(requested);
    return profile.id === 'original'
      ? { mode: 'direct', profile, reason: 'Original profile requested: direct play.' }
      : { mode: 'transcode', profile, reason: `${profile.label} profile requested.` };
  }
  const mimeAccepted = sink.some(
    (entry) =>
      entry.mimeType === source.mimeType ||
      (entry.mimeType.endsWith('/*') && source.mimeType.startsWith(entry.mimeType.slice(0, -1))),
  );
  const codecOk = source.videoCodec !== null && DIRECT_VIDEO_CODECS.has(source.videoCodec);
  if (sink.length > 0 && mimeAccepted && codecOk) {
    return {
      mode: 'direct',
      profile: RENDERER_PROFILES[0]!,
      reason: `Renderer accepts ${source.mimeType} and ${source.videoCodec}: direct play.`,
    };
  }
  const height = source.height ?? 720;
  const profile = (
    height > 1080
      ? RENDERER_PROFILES[1]
      : height > 720
        ? RENDERER_PROFILES[1]
        : height > 480
          ? RENDERER_PROFILES[2]
          : RENDERER_PROFILES[3]
  )!;
  const reason =
    sink.length === 0
      ? 'Renderer sink list unavailable: transcoding to H.264/AAC MPEG-TS, the DLNA lowest common denominator.'
      : !codecOk
        ? `Source codec ${source.videoCodec ?? 'unknown'} is not a television codec: transcoding.`
        : `Renderer does not list ${source.mimeType}: transcoding.`;
  return { mode: 'transcode', profile, reason };
}
