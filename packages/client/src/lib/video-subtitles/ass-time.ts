import { hms } from './hms';

export function assTime(raw: string): number | null {
  const match = /^(\d+):(\d{2}):(\d{2})\.(\d{1,2})$/.exec(raw.trim());
  return match ? hms(match[1], match[2]!, match[3]!, match[4]!.padEnd(3, '0')) : null;
}
