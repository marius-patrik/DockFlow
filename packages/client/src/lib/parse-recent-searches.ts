import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

export function parseRecentSearches(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((entry): entry is string => typeof entry === 'string').slice(0, 12);
  } catch (error) {
    ignoreCaughtError(
      'parse recent searches',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return [];
  }
}
