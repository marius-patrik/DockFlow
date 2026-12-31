import { LOSSLESS_FORMATS } from './music-library-health';

export function isLosslessFormat(format: string | null): boolean {
  return format != null && LOSSLESS_FORMATS.has(format.toLowerCase());
}
