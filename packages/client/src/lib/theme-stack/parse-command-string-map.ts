import { isRecord } from './is-record';

export function parseCommandStringMap(
  raw: unknown,
  maxValueLength: number,
): Record<string, string> {
  const overrides: Record<string, string> = {};
  if (!isRecord(raw)) return overrides;
  for (const [commandId, value] of Object.entries(raw)) {
    if (Object.keys(overrides).length >= 512) break;
    if (commandId.length > 128 || typeof value !== 'string' || value.length > maxValueLength) {
      continue;
    }
    overrides[commandId] = value;
  }
  return overrides;
}
