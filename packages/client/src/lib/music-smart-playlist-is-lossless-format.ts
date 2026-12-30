import { LOSSLESS_FORMATS } from './music-smart-playlist';

export function isLosslessFormat(format: string | null | undefined): boolean {
  if (!format) return false;
  return format
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .some((part) => LOSSLESS_FORMATS.has(part));
}
