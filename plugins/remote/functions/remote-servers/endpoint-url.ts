import { resolveRemoteServerEndpoints } from '@dockflow/lib/remote-servers/resolve-remote-server-endpoints';
import { assertApiPath } from './active-endpoint-assert-api-path';
import { activeEndpointState } from './active-endpoint-state';

/**
 * URL for an HTTP endpoint on the active server. Same-origin keeps
 * the relative path untouched; a remote entry yields its absolute URL.
 */
export function endpointUrl(path: string): string {
  assertApiPath(path);
  return activeEndpointState.active
    ? resolveRemoteServerEndpoints(activeEndpointState.active).apiUrl(path)
    : path;
}
