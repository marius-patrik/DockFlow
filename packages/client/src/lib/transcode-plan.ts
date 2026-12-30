import type { TranscodePlan } from './music-formats';
import { transcodeProfile } from './transcode-profile';

/** ffmpeg plan for one profile; warns instead of pretending a
 *  higher bitrate improves a lossy source. */
export function transcodePlan(
  profileId: string,
  source: {
    durationMs?: number | null | undefined;
    bitrateKbps?: number | null | undefined;
    lossless?: boolean | undefined;
  },
): TranscodePlan | null {
  const chosen = transcodeProfile(profileId);
  if (!chosen) return null;
  if (chosen.codec === 'copy') {
    return { profile: chosen, ffmpegArgs: ['-c:a', 'copy'], estimatedBytes: null, warning: null };
  }
  const kbps = chosen.bitrateKbps ?? 192;
  const estimatedBytes =
    source.durationMs && source.durationMs > 0
      ? Math.round(((kbps * 1000) / 8) * (source.durationMs / 1000))
      : null;
  const warning =
    source.lossless === false && source.bitrateKbps && kbps > source.bitrateKbps
      ? `Source is ${Math.round(source.bitrateKbps)} kbps lossy; ${kbps} kbps adds size, not quality.`
      : null;
  return {
    profile: chosen,
    ffmpegArgs: ['-vn', '-c:a', chosen.codec, '-b:a', `${kbps}k`],
    estimatedBytes,
    warning,
  };
}
