/** Extra terminal sessions are dynamic Dockview tabs: id `terminal:<n>`
 * (n >= 2; the first session keeps the plain `terminal` registry id so
 * saved layouts, pins and start-panel settings keep working). */
export const TERMINAL_SESSION_PREFIX = 'terminal:';
export const TERMINAL_SESSION_COMPONENT = 'terminal-session';

export function isTerminalPanelId(id: string | null | undefined): boolean {
  return id === 'terminal' || (id?.startsWith(TERMINAL_SESSION_PREFIX) ?? false);
}

/** Session number for a terminal panel id: 1 for `terminal`, n for
 * `terminal:<n>`, null for non-terminal or malformed ids. */
export function terminalSessionNumber(id: string | null | undefined): number | null {
  if (id === 'terminal') return 1;
  if (!id?.startsWith(TERMINAL_SESSION_PREFIX)) return null;
  const parsed = Number.parseInt(id.slice(TERMINAL_SESSION_PREFIX.length), 10);
  return Number.isInteger(parsed) && parsed >= 2 ? parsed : null;
}
