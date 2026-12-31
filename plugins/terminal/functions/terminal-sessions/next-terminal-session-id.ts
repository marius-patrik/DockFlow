import { terminalSessionNumber } from '@dockflow/lib/terminal-sessions/terminal-session-number';
import { TERMINAL_SESSION_PREFIX } from './is-terminal-panel-id';

/** Lowest free extra-session id (`terminal:2`, `terminal:3`, …) given the
 * panel ids currently open, so closed numbers are reused. */
export function nextTerminalSessionId(openPanelIds: Iterable<string>): string {
  const used = new Set<number>();
  for (const id of openPanelIds) {
    const number = terminalSessionNumber(id);
    if (number !== null) used.add(number);
  }
  let candidate = 2;
  while (used.has(candidate)) candidate += 1;
  return `${TERMINAL_SESSION_PREFIX}${candidate}`;
}
