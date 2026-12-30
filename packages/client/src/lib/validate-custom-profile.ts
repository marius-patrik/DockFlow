import { CONTAINER_AUDIO, CONTAINER_VIDEO, type CustomProfileValidation } from './video-recording';

/** Container/codec compatibility for the custom-profile editor and
 * the server gate (same rules both sides). */
export function validateCustomProfile(profile: {
  container: string;
  videoCodec: string | null;
  audioCodec: string | null;
  crf: number | null;
  videoBitrateKbps: number | null;
  audioBitrateKbps: number | null;
  maxHeight: number | null;
  fps: number | null;
  faststart: boolean;
}): CustomProfileValidation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const videoAllowed = CONTAINER_VIDEO[profile.container];
  const audioAllowed = CONTAINER_AUDIO[profile.container];
  if (!videoAllowed || !audioAllowed) {
    errors.push(`Unknown container: ${profile.container}`);
    return { ok: false, errors, warnings };
  }
  if (profile.videoCodec && !videoAllowed.includes(profile.videoCodec))
    errors.push(
      videoAllowed.length === 0
        ? `${profile.container} is audio-only; remove the video codec`
        : `${profile.videoCodec} cannot go into ${profile.container} (allowed: ${videoAllowed.join(', ')})`,
    );
  if (profile.audioCodec && !audioAllowed.includes(profile.audioCodec))
    errors.push(
      audioAllowed.length === 0
        ? `${profile.container} carries no audio; remove the audio codec`
        : `${profile.audioCodec} cannot go into ${profile.container} (allowed: ${audioAllowed.join(', ')})`,
    );
  if (!profile.videoCodec && !profile.audioCodec)
    errors.push('Pick at least a video or an audio codec');
  if (
    profile.videoCodec === 'copy' &&
    (profile.crf !== null || profile.maxHeight !== null || profile.fps !== null)
  )
    warnings.push('Stream copy ignores CRF, scale and fps');
  if (profile.videoCodec && profile.videoCodec !== 'copy' && profile.videoCodec !== 'gif') {
    if (profile.crf === null && !profile.videoBitrateKbps)
      warnings.push('No CRF or video bitrate: encoder default quality applies');
    if (profile.crf !== null && profile.videoBitrateKbps)
      warnings.push('CRF + bitrate cap: bitrate acts as a ceiling');
  }
  if (profile.faststart && profile.container !== 'mp4' && profile.container !== 'mov')
    warnings.push('Faststart only applies to MP4/MOV');
  if (profile.container === 'gif' && profile.fps === null)
    warnings.push('GIF without fps uses the source frame rate (large files)');
  return { ok: errors.length === 0, errors, warnings };
}
