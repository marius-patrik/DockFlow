import { hms } from './hms';

export function ttmlTime(raw: string): number | null {
  const clock = /^(?:(\d+):)?(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?$/.exec(raw.trim());
  if (clock) return hms(clock[1], clock[2]!, clock[3]!, clock[4] ?? '0');
  const offset = /^([\d.]+)(h|m|s|ms|f)$/.exec(raw.trim());
  if (!offset) return null;
  const value = Number(offset[1]);
  const factor = { h: 3600, m: 60, s: 1, ms: 0.001, f: 1 / 25 }[offset[2] as 'h'] ?? 1;
  return value * factor;
}
