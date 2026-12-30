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
