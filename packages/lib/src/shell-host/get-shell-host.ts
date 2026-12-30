import { shellHostState } from './shell-host-state';
import type { ShellHost } from './shell-host-types';

/** The registered shell host, or the no-op defaults before registration. */
export function getShellHost(): ShellHost {
  return shellHostState.host;
}
