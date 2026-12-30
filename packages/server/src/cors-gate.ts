import { classifyOrigin } from './classify-origin';
import {
  ALLOWED_METHODS,
  ALLOWED_REQUEST_HEADERS,
  MUTATING_METHODS,
  PREFLIGHT_MAX_AGE_SECONDS,
} from './cors';
import { appendVary } from './cors-append-vary';
import { setCorsHeaders } from './cors-set-cors-headers';
import { isOauthPublicPath } from './is-oauth-public-path';

function isPreflight(request: Request): boolean {
  return (
    request.method === 'OPTIONS' &&
    request.headers.has('origin') &&
    request.headers.has('access-control-request-method')
  );
}

/** Paths whose GET is a long-lived credentialed stream, not a read. */
function isCredentialedStream(request: Request, pathname: string): boolean {
  if (request.headers.get('upgrade')?.toLowerCase() === 'websocket') return true;
  return pathname === '/api/acp/events';
}

/**
 * Gate run before routing `/api/*`. Returns a response when the
 * request is a CORS preflight or a cross-origin request that must be
 * refused (CSRF/CSWSH); null when routing should proceed.
 */
export function corsGate(request: Request, allowedOrigins: readonly string[]): Response | null {
  const { pathname } = new URL(request.url);
  if (isOauthPublicPath(pathname)) {
    if (isPreflight(request)) {
      return new Response(null, {
        status: 204,
        headers: {
          'access-control-allow-origin': '*',
          'access-control-allow-methods': 'POST, OPTIONS',
          'access-control-allow-headers': 'content-type, authorization',
          'access-control-max-age': String(PREFLIGHT_MAX_AGE_SECONDS),
          vary: 'Origin',
        },
      });
    }
    return null;
  }
  if (!pathname.startsWith('/api/')) return null;
  const decision = classifyOrigin(request, allowedOrigins);

  if (isPreflight(request)) {
    if (decision === 'denied') {
      return Response.json(
        { error: 'origin not trusted; add it to TRUSTED_ORIGINS on this server' },
        { status: 403, headers: { vary: 'Origin' } },
      );
    }
    const headers = new Headers();
    setCorsHeaders(request, headers, allowedOrigins);
    headers.set('access-control-allow-methods', ALLOWED_METHODS);
    const requested = (request.headers.get('access-control-request-headers') ?? '')
      .split(',')
      .map((header) => header.trim().toLowerCase())
      .filter((header) => ALLOWED_REQUEST_HEADERS.has(header));
    if (requested.length > 0) {
      headers.set('access-control-allow-headers', requested.join(', '));
    }
    // Chrome Private Network Access: a public/tailnet client origin
    // calling a loopback/LAN server preflights with this header and
    // needs the explicit opt-in, granted only to trusted origins.
    if (request.headers.get('access-control-request-private-network') === 'true') {
      headers.set('access-control-allow-private-network', 'true');
    }
    headers.set('access-control-max-age', String(PREFLIGHT_MAX_AGE_SECONDS));
    appendVary(headers, 'Access-Control-Request-Headers');
    appendVary(headers, 'Access-Control-Request-Private-Network');
    return new Response(null, { status: 204, headers });
  }

  if (
    decision === 'denied' &&
    pathname !== '/api/health' &&
    (MUTATING_METHODS.has(request.method) || isCredentialedStream(request, pathname))
  ) {
    return Response.json(
      { error: 'origin not trusted; add it to TRUSTED_ORIGINS on this server' },
      { status: 403, headers: { vary: 'Origin' } },
    );
  }
  return null;
}
