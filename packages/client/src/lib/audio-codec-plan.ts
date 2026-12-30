import { channelLayoutPlan } from './channel-layout-plan';
import { classifyAudioCodec } from './classify-audio-codec';
import type { AudioCodecPlan } from './video-audio-codecs';

/**
 * One playback decision for a probed audio stream (§4): direct only
 * when the client probes decode of this codec; otherwise a transparent
 * server transcode — no user action, never a refusal. Bitstream
 * passthrough is status-stated (browser/Tauri limits, §30): the server
 * decodes and the client receives PCM/AAC, so AV receivers see decoded
 * audio, not the original bitstream.
 */
export function audioCodecPlan(input: {
  codecName?: string | null | undefined;
  profile?: string | null | undefined;
  sampleFmt?: string | null | undefined;
  channels?: number | null | undefined;
  channelLayout?: string | null | undefined;
  sampleRate?: number | null | undefined;
  clientDirect?: boolean | undefined;
  outputChannels?: number | null | undefined;
  disabled?: boolean | undefined;
}): AudioCodecPlan {
  const classification = classifyAudioCodec(input);
  const layout = channelLayoutPlan(input);
  const reasons: string[] = [];
  const warnings: string[] = [];
  const passthrough =
    'Bitstream passthrough status: browsers and the Tauri webview expose no HDMI/ARC bitstream path (§30), so AC-3/E-AC-3/DTS/TrueHD are decoded server-side and delivered as AAC/PCM; an AV receiver receives decoded audio, not the original bitstream.';
  if (input.disabled) {
    return {
      action: 'disabled',
      label: classification.codec?.label ?? input.codecName ?? 'Audio',
      status: classification.codec?.status ?? 'unknown',
      transcodeTarget: null,
      reasons: ['Audio track disabled: video-only playback, no audio stream is mapped or served.'],
      warnings,
      layout,
      passthrough,
    };
  }
  const sampleRate = input.sampleRate ?? 0;
  if (sampleRate > 0 && sampleRate < 16_000) {
    reasons.push(
      `${sampleRate} Hz telephony-rate source: upsampled cleanly server-side, no pitch change.`,
    );
  } else if (sampleRate > 48_000) {
    reasons.push(
      `${Math.round(sampleRate / 1000)} kHz hi-res source: direct where probed, ladder renditions resample to 48 kHz (§10 resampler quality).`,
    );
  }
  if (classification.bitDepth != null && classification.bitDepth >= 24) {
    reasons.push(
      `${classification.bitDepth}-bit${classification.float ? ' float' : ''} samples: preserved through server decode, dithered only at the final AAC/PCM step.`,
    );
  }
  if (classification.heAac) {
    reasons.push(
      `HE-AAC ${classification.heAac} (SBR${classification.heAac === 'v2' ? '+parametric stereo' : ''}): decoded at full rate, not the half-rate core.`,
    );
  }
  if (layout.downmix) reasons.push(layout.note);
  if (!classification.codec) {
    return {
      action: input.codecName ? 'transcode' : 'probe',
      label: input.codecName ?? 'Unknown codec',
      status: 'unknown',
      transcodeTarget: input.codecName ? 'AAC-LC stereo' : null,
      reasons: [classification.note, ...reasons],
      warnings,
      layout,
      passthrough,
    };
  }
  const codec = classification.codec;
  if (codec.objectBased) {
    warnings.push(
      `${codec.label}: object audio (Atmos/DTS:X) is status-stated — the channel bed plays decoded; objects need a licensed renderer (§30).`,
    );
  }
  if (codec.lossless) {
    reasons.push(
      `${codec.label} is lossless: the master file is untouched; only the served rendition is encoded.`,
    );
  }
  const direct = Boolean(input.clientDirect) && codec.clientDirect !== 'never' && !layout.downmix;
  if (direct) {
    reasons.push(`Client probes ${codec.label} decode: plays direct, server only serves ranges.`);
    return {
      action: 'direct',
      label: codec.label,
      status: codec.status,
      transcodeTarget: null,
      reasons,
      warnings,
      layout,
      passthrough,
    };
  }
  reasons.push(
    codec.clientDirect === 'never'
      ? `${codec.label} is not browser-decodable: transparent server transcode to ${codec.transcodeTarget}, no user action.`
      : layout.downmix
        ? `${codec.label} decodes server-side so the ${layout.label}→stereo downmix is exact, then serves AAC.`
        : `${codec.label} not probed as client-decodable here: server transcode to ${codec.transcodeTarget}.`,
  );
  if (codec.status === 'partial') warnings.push(codec.note);
  return {
    action: 'transcode',
    label: codec.label,
    status: codec.status,
    transcodeTarget: codec.transcodeTarget,
    reasons,
    warnings,
    layout,
    passthrough,
  };
}
