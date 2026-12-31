import { clamp } from './video-and-more';

export function smartDownloadPlan(input: {
  durationSec: number;
  sourceHeight: number;
  sourceBitrateKbps?: number | undefined;
  device: { maxHeight: number; maxBitrateKbps: number; codecs?: string[] | undefined };
  sourceCodec?: string | undefined;
}) {
  const height = Math.min(
    clamp(input.sourceHeight, 144, 4320),
    clamp(input.device.maxHeight, 144, 4320),
  );
  const bitrate = Math.min(
    clamp(input.sourceBitrateKbps ?? 8000, 200, 100000),
    clamp(input.device.maxBitrateKbps, 200, 100000),
  );
  const codecOk =
    !input.sourceCodec ||
    !input.device.codecs?.length ||
    input.device.codecs.map((c) => c.toLowerCase()).includes(input.sourceCodec.toLowerCase());
  const copy = height >= input.sourceHeight && bitrate >= (input.sourceBitrateKbps ?? 0) && codecOk;
  return {
    action: copy ? ('copy' as const) : ('transcode' as const),
    height,
    bitrateKbps: bitrate,
    estimatedBytes: Math.round((clamp(input.durationSec, 0, 86400) * bitrate * 1000) / 8),
    reason: copy
      ? 'source already fits device profile'
      : !codecOk
        ? 'codec not supported by device'
        : 'source exceeds device profile',
  };
}
