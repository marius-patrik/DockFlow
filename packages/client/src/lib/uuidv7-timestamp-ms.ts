import { isUuidv7 } from './is-uuidv7';

/** Embedded creation time (ms since epoch), or null if not a UUIDv7. */
export function uuidv7TimestampMs(value: string): number | null {
  if (!isUuidv7(value)) return null;
  return Number.parseInt(value.replaceAll('-', '').slice(0, 12), 16);
}
