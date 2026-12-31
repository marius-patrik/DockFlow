import { LOSSLESS } from './music-discovery';

export function isLosslessFormat(format: string | null): boolean {
  return format != null && LOSSLESS.has(format.toLowerCase().replace(/^\./, ''));
}
