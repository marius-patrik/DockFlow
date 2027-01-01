import { classifyOrigin } from './classify-origin';
import { setCorsHeaders } from './cors-set-cors-headers';
import { isOauthPublicPath } from './is-oauth-public-path';

/**
 * Decorate a routed `/api/*` response with CORS headers for the
 * request's origin. Streaming bodies pass through untouched (headers
 * are cloned, the body stream is shared).
 */
export function withCorsHeaders(
  request: Request,
  response: Response,
  allowedOrigins: readonly string[],
): Response {
  const { pathname } = new URL(request.url);
  if (isOauthPublicPath(pathname)) {
    const headers = new Headers(response.headers);
    headers.set('access-control-allow-origin', '*');
    headers.delete('access-control-allow-credentials');
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  if (!pathname.startsWith('/api/')) return response;
  if (pathname === '/api/health') {
    // Health stays readable cross-origin so a client can tell
    // "reachable, origin not trusted" from "down", but a wildcard
    // ACAO fails credentialed probes: trusted/same origins get the
    // exact-origin credentialed echo, everyone else the wildcard
    // without credentials.
    const headers = new Headers(response.headers);
    const decision = classifyOrigin(request, allowedOrigins);
    if (decision === 'allowed' || decision === 'same-origin') {
      setCorsHeaders(request, headers, allowedOrigins);
    } else {
      headers.set('access-control-allow-origin', '*');
      headers.delete('access-control-allow-credentials');
    }
    return new Response(response.body, {
      status: response.status,
      statusText: response.statusText,
      headers,
    });
  }
  if (!request.headers.has('origin')) return response;
  const headers = new Headers(response.headers);
  setCorsHeaders(request, headers, allowedOrigins);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
