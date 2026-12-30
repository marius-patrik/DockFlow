import { setCorsHeaders } from './cors-set-cors-headers';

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
  if (!pathname.startsWith('/api/') || pathname === '/api/health') return response;
  if (!request.headers.has('origin')) return response;
  const headers = new Headers(response.headers);
  setCorsHeaders(request, headers, allowedOrigins);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}
