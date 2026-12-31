import { remoteHostState } from './remote-host-state';
import type { RemoteHost } from './remote-host-types';

/** Register (merge) the remote host. Called by the client glue
 * before the Remote surfaces load. */
export function registerRemoteHost(partial: Partial<RemoteHost>): void {
  remoteHostState.host = { ...remoteHostState.host, ...partial };
}
