import { boundedInteger } from './music-metadata-bounded-integer';

/** Parse ID3-style "3/12" track/disc values. */
export function parseMusicPosition(value: unknown): number | null {
  const match = String(value ?? '').match(/^\s*(\d{1,4})/);
  return match ? boundedInteger(Number(match[1]), 1, 9999) : null;
}
