import { activeEndpointState } from './active-endpoint-state';

/**
 * Rewrite a request aimed at the serving origin onto the active
 * server. Used as the fetch implementation for clients whose base
 * URL is fixed at construction (Better Auth, tRPC): the path/query
 * are preserved, only the origin moves, and credentials follow.
 * Requests to any other origin pass through untouched.
 */
export function rewriteEndpointRequest(
  input: string | URL | Request,
  init: RequestInit | undefined,
  fallbackOrigin: string,
): { input: string | URL | Request; init: RequestInit | undefined } {
  if (!activeEndpointState.active) return { input, init };
  const raw = input instanceof Request ? input.url : String(input);
  let url: URL;
  try {
    url = new URL(raw, fallbackOrigin);
  } catch {
    return { input, init };
  }
  if (
    url.origin !== new URL(fallbackOrigin).origin &&
    url.origin !== activeEndpointState.active.origin
  ) {
    return { input, init };
  }
  const target = new URL(`${url.pathname}${url.search}`, activeEndpointState.active.origin).href;
  const nextInit: RequestInit = { ...init, credentials: 'include' };
  if (input instanceof Request) {
    return { input: new Request(target, input), init: nextInit };
  }
  return { input: target, init: nextInit };
}
