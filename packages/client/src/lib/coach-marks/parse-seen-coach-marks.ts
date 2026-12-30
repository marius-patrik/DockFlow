import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { COACH_MARK_IDS } from './coach-mark-registry';

/** Parse stored seen ids; junk and unknown ids are dropped. */
export function parseSeenCoachMarks(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set(parsed.filter((id): id is string => typeof id === 'string'));
    return COACH_MARK_IDS.filter((id) => seen.has(id));
  } catch (error) {
    ignoreCaughtError(
      'parse seen coach marks',
      error,
      'junk storage reads as no coach marks seen yet',
    );
    return [];
  }
}
