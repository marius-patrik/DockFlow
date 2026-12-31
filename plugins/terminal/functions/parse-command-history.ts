import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { COMMAND_HISTORY_LIMIT } from './record-command-history';

/** Parse the persisted history JSON; junk resolves to an empty list. */
export function parseCommandHistory(raw: string | null): string[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
      .slice(0, COMMAND_HISTORY_LIMIT);
  } catch (error) {
    ignoreCaughtError(
      'parse command history',
      error,
      'junk persisted history reads as an empty list',
    );
    return [];
  }
}
