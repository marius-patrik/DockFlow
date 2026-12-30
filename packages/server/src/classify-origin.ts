import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { OriginDecision } from './cors';

/**
 * Classify a request's Origin against the exact-origin allowlist.
 * `Origin: null` (sandboxed frames, some redirects) is never trusted.
 */
export function classifyOrigin(
  request: Request,
  allowedOrigins: readonly string[],
): OriginDecision {
  const origin = request.headers.get('origin');
  if (!origin) return 'no-origin';
  let requestOrigin: string;
  try {
    requestOrigin = new URL(request.url).origin;
  } catch (error) {
    ignoreCaughtError(
      'classify origin in cors',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return 'denied';
  }
  if (origin === requestOrigin) return 'same-origin';
  return allowedOrigins.includes(origin) ? 'allowed' : 'denied';
}
