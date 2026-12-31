/** Caps keep the persisted scrollback small and recent. */
export const SCROLLBACK_MAX_LINES = 500;
export const SCROLLBACK_MAX_CHARS = 128_000;

/**
 * Trim to the newest lines within both caps, dropping trailing blank
 * lines (the live prompt area) so a restore ends at real output.
 */
export function capScrollbackLines(lines: string[]): string[] {
  const trimmed = [...lines];
  while (trimmed.length > 0 && trimmed[trimmed.length - 1]?.trim() === '') trimmed.pop();
  let result = trimmed.slice(-SCROLLBACK_MAX_LINES);
  let chars = result.reduce((sum, line) => sum + line.length + 1, 0);
  while (chars > SCROLLBACK_MAX_CHARS && result.length > 1) {
    chars -= (result[0]?.length ?? 0) + 1;
    result = result.slice(1);
  }
  return result;
}
