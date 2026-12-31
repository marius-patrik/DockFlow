import { LOSSLESS_FORMATS } from './music-residency';

export function isLosslessFormat(format: string | null | undefined): boolean {
  return LOSSLESS_FORMATS.has((format ?? '').toLowerCase().replace(/^\./, ''));
}
