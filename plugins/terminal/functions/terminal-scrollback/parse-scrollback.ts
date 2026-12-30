import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { capScrollbackLines, SCROLLBACK_MAX_CHARS } from './cap-scrollback-lines';

/** Scrollback older than a week is stale context, not recovery. */
export const SCROLLBACK_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** Fail-closed parse; expired or corrupt scrollback reads as none. */
export function parseScrollback(raw: unknown, now: number): string[] {
  if (typeof raw !== 'string' || raw.length > SCROLLBACK_MAX_CHARS + 4096) return [];
  try {
    const parsed = JSON.parse(raw) as { lines?: unknown; savedAt?: unknown };
    if (!Array.isArray(parsed.lines) || typeof parsed.savedAt !== 'number') return [];
    if (now - parsed.savedAt > SCROLLBACK_MAX_AGE_MS) return [];
    return capScrollbackLines(
      parsed.lines.filter((line): line is string => typeof line === 'string'),
    );
  } catch (error) {
    ignoreCaughtError(
      'parse terminal scrollback',
      error,
      'corrupt scrollback reads as none to restore',
    );
    return [];
  }
}
