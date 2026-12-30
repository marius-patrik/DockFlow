import type { Raw } from './project-settings';
import { isRecord } from './project-settings-is-record';

export function section(raw: Raw, key: string): Raw {
  if (!isRecord(raw[key])) raw[key] = {};
  return raw[key] as Raw;
}
