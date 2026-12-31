import { classifyVideoCodec } from './classify-video-codec';
import { displayGeometryPlan } from './display-geometry-plan';
import { hdrPlan } from './hdr-plan';
import type { StereoMode, VideoCodecPlan } from './video-codecs';

/**
 * One playback decision for a probed video stream (§3): direct only
 * when the client probes decode of this codec/profile/bit-depth;
 * otherwise a transparent server transcode — no user action, never a
 * refusal. Status-only cases state why and what to do instead.
 */
export function videoCodecPlan(input: {
  codecName?: string | null | undefined;
  profile?: string | null | undefined;
  pixFmt?: string | null | undefined;
  width?: number | null | undefined;
  height?: number | null | undefined;
  fps?: number | null | undefined;
  clientDirect?: boolean | undefined;
  colorTransfer?: string | null | undefined;
  colorPrimaries?: string | null | undefined;
  hasStaticMetadata?: boolean | undefined;
  hdr10Plus?: boolean | undefined;
  dolbyVisionProfile?: number | null | undefined;
  clientHdr?: boolean | undefined;
  fieldOrder?: string | null | undefined;
  sarNum?: number | null | undefined;
  sarDen?: number | null | undefined;
  rotationMetadata?: number | null | undefined;
  rotationOverride?: number | null | undefined;
  stereoMode?: StereoMode | null | undefined;
}): VideoCodecPlan {
  const classification = classifyVideoCodec(input);
  const hdr = hdrPlan(input);
  const geometry = displayGeometryPlan(input);
  const reasons: string[] = [];
  const warnings: string[] = [...hdr.warnings, ...geometry.warnings];
  const width = input.width ?? 0;
  const height = input.height ?? 0;
  const fps = input.fps ?? 0;
  if (width >= 7680 || height >= 4320) {
    warnings.push(
      '8K source: the rendition ladder caps at the client display; the 8K master is not streamed whole.',
    );
  } else if (width >= 3840 || height >= 2160) {
    reasons.push('4K source: ladder offers 2160p down to 360p, capped by display and bandwidth.');
  }
  if (fps > 60) {
    warnings.push(
      `High frame rate (${Math.round(fps)} fps): direct where the display supports it, ladder renditions may cap at 60 fps.`,
    );
  }
  const interlaced = ['tt', 'bb', 'tb', 'bt'].includes((input.fieldOrder ?? '').toLowerCase());
  if (interlaced) {
    reasons.push(
      'Interlaced source: server deinterlaces (bwdif/yadif, §16) during transcode; direct playback states combing risk.',
    );
  }
  if (classification.hasAlpha) {
    reasons.push(
      'Alpha channel present: VP9-alpha WebM keeps transparency over the panel background; H.264 renditions composite onto the background.',
    );
    warnings.push(
      'Alpha-preserving transcode transport is partial: direct VP9-alpha plays with transparency today.',
    );
  }
  if (hdr.mode === 'status') {
    return {
      action: 'status',
      label: classification.codec?.label ?? input.codecName ?? 'Unknown codec',
      status: 'partial',
      transcodeTarget: null,
      reasons: [hdr.note],
      warnings,
      hdr,
      geometry,
    };
  }
  if (!classification.codec) {
    return {
      action: input.codecName ? 'transcode' : 'probe',
      label: input.codecName ?? 'Unknown codec',
      status: 'unknown',
      transcodeTarget: input.codecName ? 'H.264 High 8-bit' : null,
      reasons: [classification.note],
      warnings,
      hdr,
      geometry,
    };
  }
  const codec = classification.codec;
  if (classification.hi10p) {
    reasons.push(
      'Hi10P (10-bit H.264) is not browser-decodable: transparent server transcode to 8-bit, no user action.',
    );
  }
  if ((classification.bitDepth ?? 8) > 8 && !classification.hi10p) {
    reasons.push(
      `${classification.bitDepth}-bit ${codec.label}: direct only where the client probes ${classification.bitDepth}-bit decode, otherwise server transcode.`,
    );
  }
  if (
    classification.chroma &&
    classification.chroma !== '4:2:0' &&
    classification.chroma !== 'mono'
  ) {
    reasons.push(
      `${classification.chroma} chroma: client decode is rare; server transcode converts to 4:2:0.`,
    );
  }
  const direct =
    Boolean(input.clientDirect) &&
    codec.clientDirect !== 'never' &&
    !classification.hi10p &&
    !interlaced &&
    hdr.mode !== 'tonemap-sdr';
  if (direct) {
    reasons.push(`Client probes ${codec.label} decode: plays direct, server only serves ranges.`);
    return {
      action: 'direct',
      label: codec.label,
      status: codec.status,
      transcodeTarget: null,
      reasons,
      warnings,
      hdr,
      geometry,
    };
  }
  reasons.push(
    codec.clientDirect === 'never'
      ? `${codec.label} is not browser-decodable: transparent server transcode to ${codec.transcodeTarget}, no user action.`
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
    hdr,
    geometry,
  };
}
