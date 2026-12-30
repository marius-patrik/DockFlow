import { shellHostState } from './shell-host-state';
import type { ShellHost } from './shell-host-types';

/**
 * Register (merge) the client shell host. Called once by the client
 * store glue for the app-store members and once by the settings shim
 * for the i18n members; later calls merge over earlier ones.
 */
export function registerShellHost(partial: Partial<ShellHost>): void {
  shellHostState.host = { ...shellHostState.host, ...partial };
  shellHostState.registered = true;
  for (const listener of shellHostState.listeners) listener(shellHostState.host);
}
