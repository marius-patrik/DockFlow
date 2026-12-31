import { byId, type QualityBadge } from './music-formats';

/** Lossless/hi-res/lossy badge from format + probe numbers. */
export function qualityBadge(input: {
  formatId?: string | null | undefined;
  bitDepth?: number | null | undefined;
  sampleRateHz?: number | null | undefined;
  bitrateKbps?: number | null | undefined;
}): QualityBadge {
  const format = input.formatId ? byId.get(input.formatId) : undefined;
  if (!format) return { kind: 'unknown', label: 'Unknown quality', hiRes: false };
  const depth = input.bitDepth && input.bitDepth > 0 ? input.bitDepth : null;
  const rate = input.sampleRateHz && input.sampleRateHz > 0 ? input.sampleRateHz : null;
  if (format.lossless) {
    const hiRes = (depth !== null && depth > 16) || (rate !== null && rate > 48_000);
    const detail = [
      depth ? `${depth}-bit` : null,
      rate ? `${Math.round(rate / 100) / 10} kHz` : null,
    ]
      .filter(Boolean)
      .join('/');
    return {
      kind: hiRes ? 'hi-res-lossless' : 'lossless',
      label: `${hiRes ? 'Hi-Res Lossless' : 'Lossless'} ${format.label}${detail ? ` ${detail}` : ''}`,
      hiRes,
    };
  }
  const bitrate =
    input.bitrateKbps && input.bitrateKbps > 0 ? ` ${Math.round(input.bitrateKbps)} kbps` : '';
  return { kind: 'lossy', label: `${format.label}${bitrate}`, hiRes: false };
}
