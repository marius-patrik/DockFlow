import { DOC_VERSION_THROTTLE_MS } from './doc-log';

/** Pure throttle decision, unit-tested without a database. */
export function shouldRecordDocVersion(input: {
  lastVersionAt: Date | null;
  now: Date;
  name?: string | null | undefined;
}): boolean {
  if (input.name?.trim()) return true;
  if (!input.lastVersionAt) return true;
  return input.now.getTime() - input.lastVersionAt.getTime() >= DOC_VERSION_THROTTLE_MS;
}
