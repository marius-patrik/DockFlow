import { remoteHostState } from './remote-host-state';
import type { RemoteHost } from './remote-host-types';

/** The registered remote host, or the signed-out/local-only defaults. */
export function getRemoteHost(): RemoteHost {
  return remoteHostState.host;
}
