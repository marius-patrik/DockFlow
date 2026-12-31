import type { RecoverySnapshot } from './backstage';
import { isRecord } from './backstage-is-record';

export function normalizeRecoverySnapshots(value: unknown): RecoverySnapshot[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter(isRecord)
    .filter(
      (item) =>
        typeof item.id === 'string' &&
        typeof item.title === 'string' &&
        typeof item.content === 'string',
    )
    .map((item) => ({
      id: item.id as string,
      title: item.title as string,
      savedAt: typeof item.savedAt === 'number' ? item.savedAt : 0,
      content: item.content as string,
    }))
    .sort((a, b) => b.savedAt - a.savedAt);
}
