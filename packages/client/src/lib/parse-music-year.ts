import { boundedInteger } from './music-metadata-bounded-integer';

/** Extract a plausible release year from tag dates such as 1999-04-01. */
export function parseMusicYear(value: unknown): number | null {
  if (typeof value === 'number') return boundedInteger(value, 1000, 9999);
  const match = String(value ?? '').match(/\b(1\d{3}|20\d{2}|21\d{2})\b/);
  return match ? Number(match[1]) : null;
}
