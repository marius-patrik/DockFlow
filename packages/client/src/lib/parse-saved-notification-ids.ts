import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

/** Parse a saved-notification id set (localStorage JSON array). */
export function parseSavedNotificationIds(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [
      ...new Set(parsed.filter((id): id is string => typeof id === 'string' && /^\d+$/.test(id))),
    ].slice(0, 500);
  } catch (error) {
    ignoreCaughtError(
      'parse saved notification ids',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
}
