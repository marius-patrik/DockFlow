import { terminalHostState } from './terminal-host-state';
import type { TerminalHost } from './terminal-host-types';

/** Register (merge) the client terminal host. Called by the client
 * glue before the Terminal panel module loads. */
export function registerTerminalHost(partial: Partial<TerminalHost>): void {
  terminalHostState.host = { ...terminalHostState.host, ...partial };
}
