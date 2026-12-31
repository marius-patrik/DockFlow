/** Extra terminal sessions are dynamic Dockview tabs: id `terminal:<n>`
 * (n >= 2; the first session keeps the plain `terminal` registry id so
 * saved layouts, pins and start-panel settings keep working). */
export const TERMINAL_SESSION_PREFIX = 'terminal:';

export const TERMINAL_SESSION_COMPONENT = 'terminal-session';

export function isTerminalPanelId(id: string | null | undefined): boolean {
  return id === 'terminal' || (id?.startsWith(TERMINAL_SESSION_PREFIX) ?? false);
}
export { terminalSessionNumber } from './terminal-session-number';
