import { type ChannelLayoutPlan, LAYOUT_BY_CHANNELS } from './video-audio-codecs';

/**
 * Channel layout + downmix decision (§4): mono→7.1 sources, stereo /
 * headphone output. Downmix coefficients follow ITU-R BS.775
 * (centre/surrounds at −3 dB, LFE dropped unless the §10 matrix says
 * otherwise); the server applies them with ffmpeg pan/aresample.
 */
export function channelLayoutPlan(input: {
  channels?: number | null | undefined;
  channelLayout?: string | null | undefined;
  outputChannels?: number | null | undefined;
}): ChannelLayoutPlan {
  const channels = Math.min(32, Math.max(0, Math.round(input.channels ?? 0)));
  const outputChannels = Math.min(8, Math.max(1, Math.round(input.outputChannels ?? 2)));
  const known = LAYOUT_BY_CHANNELS[channels];
  const label = known?.label ?? (channels > 0 ? `${channels} channels` : 'unknown');
  const layout = (input.channelLayout ?? '').trim() || known?.layout || 'unknown';
  const downmix = channels > outputChannels;
  const coefficients = !downmix
    ? null
    : outputChannels === 1
      ? 'mono = 0.5·(L+R) + 0.707·C + 0.5·(Ls+Rs); LFE dropped'
      : channels >= 6
        ? 'Lo = L + 0.707·C + 0.707·Ls; Ro = R + 0.707·C + 0.707·Rs; LFE dropped'
        : 'Lo = L + 0.707·C; Ro = R + 0.707·C (surrounds fold at 0.707 where present)';
  return {
    channels,
    label,
    layout,
    outputChannels,
    downmix,
    coefficients,
    note:
      channels === 0
        ? 'Channel count unknown until ffprobe reads the stream.'
        : downmix
          ? `${label} (${layout}) downmixes to ${outputChannels === 1 ? 'mono' : 'stereo'} server-side; dialogue stays centred, no clipping (normalised).`
          : channels < outputChannels
            ? `${label} source plays as-is on ${outputChannels}-channel output (no fake upmix; §10 spatial widening is opt-in).`
            : `${label} (${layout}) matches the output; no downmix.`,
  };
}
