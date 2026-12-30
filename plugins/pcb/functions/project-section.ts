import { isRecord } from './project-is-record';

export function section(raw: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = raw[key];
  if (isRecord(value)) return value;
  const created: Record<string, unknown> = {};
  raw[key] = created;
  return created;
}
