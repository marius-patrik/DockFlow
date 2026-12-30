import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
export const COMMAND_HISTORY_LIMIT = 500;
const COMMAND_HISTORY_MAX_CHARS = 2000;

/**
 * Prepend a submitted command to the history (newest first): blank
 * commands drop, an immediate repeat of the newest entry dedupes (the
 * input tracker and OSC 633 `E` both report the same submission), and
 * the list caps at {@link COMMAND_HISTORY_LIMIT}.
 */
export function recordCommandHistory(history: string[], command: string): string[] {
  const trimmed = command.trim().slice(0, COMMAND_HISTORY_MAX_CHARS);
  if (!trimmed || history[0] === trimmed) return history;
  return [trimmed, ...history.filter((entry) => entry !== trimmed)].slice(0, COMMAND_HISTORY_LIMIT);
}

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

/** History entries matching every whitespace-separated query token
 * (case-insensitive substring), newest first. */
export function filterCommandHistory(history: string[], query: string): string[] {
  const tokens = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return history;
  return history.filter((entry) => {
    const haystack = entry.toLowerCase();
    return tokens.every((token) => haystack.includes(token));
  });
}
