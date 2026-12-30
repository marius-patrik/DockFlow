import { rewriteEndpointRequest } from './rewrite-endpoint-request';

/** Fetch that follows the active server; drop-in for fixed-base clients. */
export function endpointFetch(
  input: string | URL | Request,
  init?: RequestInit,
): Promise<Response> {
  const fallbackOrigin =
    typeof window === 'undefined' ? 'http://localhost' : window.location.origin;
  const rewritten = rewriteEndpointRequest(input, init, fallbackOrigin);
  return fetch(rewritten.input, rewritten.init);
}
