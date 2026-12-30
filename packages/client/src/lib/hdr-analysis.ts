import { clamp } from './video-and-more';

export function hdrAnalysis(input: {
  maxCll?: number | undefined;
  maxFall?: number | undefined;
  minLuminance?: number | undefined;
  transfer?: string | undefined;
  dolbyVision?: boolean | undefined;
}) {
  const maxCll = clamp(input.maxCll ?? 0, 0, 10000);
  const maxFall = clamp(input.maxFall ?? 0, 0, 10000);
  const transfer = (input.transfer ?? '').toLowerCase();
  const format = input.dolbyVision
    ? 'Dolby Vision'
    : transfer.includes('hlg')
      ? 'HLG'
      : transfer.includes('pq') || transfer.includes('smpte2084') || maxCll > 0
        ? 'HDR10'
        : 'SDR/unknown';
  return {
    format,
    maxCll,
    maxFall,
    minLuminance: clamp(input.minLuminance ?? 0, 0, 1),
    toneMapTargetNits:
      format === 'SDR/unknown' ? 100 : maxCll > 4000 ? 1000 : maxCll > 1000 ? 600 : 400,
    note:
      format === 'SDR/unknown'
        ? 'no HDR metadata present'
        : maxFall > maxCll && maxCll > 0
          ? 'MaxFALL exceeds MaxCLL (metadata suspect)'
          : '',
  };
}
