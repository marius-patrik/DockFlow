import { endpointFetch as canonicalEndpointFetch } from '@dockflow/lib/remote-servers/active-endpoint';

/** Fetch that follows the active server; drop-in for fixed-base clients. */
export function endpointFetch(
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> {
  return canonicalEndpointFetch(input, init);
}
