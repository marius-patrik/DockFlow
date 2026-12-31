import { classifyOrigin } from './classify-origin';
import { EXPOSED_HEADERS } from './cors';
import { appendVary } from './cors-append-vary';

export function setCorsHeaders(
  request: Request,
  headers: Headers,
  allowedOrigins: readonly string[],
): void {
  const decision = classifyOrigin(request, allowedOrigins);
  appendVary(headers, 'Origin');
  if (decision === 'allowed' || decision === 'same-origin') {
    // Exact origin echo only — never `*` alongside credentials.
    headers.set('access-control-allow-origin', request.headers.get('origin') as string);
    headers.set('access-control-allow-credentials', 'true');
    headers.set('access-control-expose-headers', EXPOSED_HEADERS);
  } else if (decision === 'denied') {
    // Strip any downstream wildcard (e.g. HLS segments) so an
    // untrusted origin cannot read a credentialed response.
    headers.delete('access-control-allow-origin');
    headers.delete('access-control-allow-credentials');
  }
  // no-origin: leave downstream headers untouched; CORS does not apply.
}
