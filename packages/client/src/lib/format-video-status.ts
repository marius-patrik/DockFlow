import type { VideoStatusInput } from './video-interface';

/** Status contributions line; locale-formatted numbers, empty parts
 * omitted, buffering stated in words (never colour-only). */
export function formatVideoStatus(input: VideoStatusInput, locale = 'en'): string {
  const number = new Intl.NumberFormat(locale, { maximumFractionDigits: 1 });
  const parts: string[] = [];
  if (input.buffering) parts.push('Buffering…');
  if (input.codec) parts.push(input.codec.toUpperCase());
  if (input.bitrateKbps && input.bitrateKbps > 0)
    parts.push(
      input.bitrateKbps >= 1000
        ? `${number.format(input.bitrateKbps / 1000)} Mb/s`
        : `${number.format(input.bitrateKbps)} kb/s`,
    );
  if (input.bufferedSec != null && input.bufferedSec >= 0)
    parts.push(`${number.format(input.bufferedSec)}s buffered`);
  if (input.droppedFrames != null && input.droppedFrames > 0)
    parts.push(`${number.format(input.droppedFrames)} dropped`);
  if (input.rate != null && input.rate !== 1) parts.push(`${number.format(input.rate)}×`);
  return parts.join(' · ');
}
