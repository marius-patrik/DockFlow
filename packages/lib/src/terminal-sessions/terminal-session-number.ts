import { TERMINAL_SESSION_PREFIX } from './is-terminal-panel-id';

/** Session number for a terminal panel id: 1 for `terminal`, n for
 * `terminal:<n>`, null for non-terminal or malformed ids. */
export function terminalSessionNumber(id: string | null | undefined): number | null {
  if (id === 'terminal') return 1;
  if (!id?.startsWith(TERMINAL_SESSION_PREFIX)) return null;
  const parsed = Number.parseInt(id.slice(TERMINAL_SESSION_PREFIX.length), 10);
  return Number.isInteger(parsed) && parsed >= 2 ? parsed : null;
}
