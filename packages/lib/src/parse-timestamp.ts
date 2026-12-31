import { clampStartSec } from '@dockflow/lib/clamp-start-sec';

/** Parse "90", "1:30" or "1:02:03" into seconds; null when unparsable. */
export function parseTimestamp(value: string): number | null {
  const text = value.trim();
  if (!text) return null;
  if (/^\d+$/.test(text)) return clampStartSec(Number(text));
  const match = text.match(/^(?:(\d+):)?([0-5]?\d):([0-5]\d)$/);
  if (!match) return null;
  const hours = match[1] ? Number(match[1]) : 0;
  return clampStartSec(hours * 3600 + Number(match[2]) * 60 + Number(match[3]));
}
