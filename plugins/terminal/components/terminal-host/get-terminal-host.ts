import { terminalHostState } from './terminal-host-state';
import type { TerminalHost } from './terminal-host-types';

/** The registered terminal host, or the signed-out defaults. */
export function getTerminalHost(): TerminalHost {
  return terminalHostState.host;
}
