import type { ConvertProfile } from './video-convert';

/** Rough output-size estimate for the convert dialog, bytes. Null
 * when neither bitrate nor a CRF heuristic can size it. */
export function estimateConvertBytes(input: {
  profile: Pick<
    ConvertProfile,
    'videoCodec' | 'videoBitrateKbps' | 'audioBitrateKbps' | 'crf' | 'maxHeight'
  >;
  durationSec: number | null;
  sourceHeight?: number | null;
}): number | null {
  if (!input.durationSec || input.durationSec <= 0) return null;
  const audioKbps = input.profile.audioBitrateKbps ?? 0;
  let videoKbps = input.profile.videoBitrateKbps ?? 0;
  if (!videoKbps && input.profile.videoCodec && input.profile.videoCodec !== 'copy') {
    // CRF heuristic at the capped height (very rough, labelled as such).
    const height = Math.min(input.profile.maxHeight ?? input.sourceHeight ?? 1080, 2160);
    const crf = input.profile.crf ?? 23;
    videoKbps = Math.round((height / 1080) ** 2 * 6000 * 2 ** ((23 - crf) / 6));
  }
  if (!videoKbps && !audioKbps) return null;
  return Math.round(((videoKbps + audioKbps) * 1000 * input.durationSec) / 8);
}
