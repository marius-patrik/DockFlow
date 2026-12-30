import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
/**
 * Parse the local-only used-apps record (UX §1 self-check). The
 * record is monotonic — an app once opened stays counted — unlike
 * the panel MRU, whose cap evicts apps behind file-tab entries and
 * would make the "you've used X of Y apps" count go backwards.
 * Junk-tolerant: anything unreadable reads as no apps recorded yet.
 */
export function parseUsedApps(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return [...new Set(parsed.filter((id): id is string => typeof id === 'string' && id !== ''))];
  } catch (error) {
    ignoreCaughtError(
      'parse used apps',
      error,
      'anything unreadable reads as no apps recorded yet',
    );
    return [];
  }
}
