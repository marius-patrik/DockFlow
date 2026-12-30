export const MUTATING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/** Headers the auth/tRPC/agent clients actually send cross-origin. */
export const ALLOWED_REQUEST_HEADERS = new Set([
  'accept',
  'authorization',
  'content-type',
  'range',
  'x-requested-with',
  // tRPC client marker + Better Auth client fetch options.
  'x-trpc-source',
  'x-skip-oauth-proxy',
]);

export const ALLOWED_METHODS = 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS';

/** Response headers cross-origin media/download code needs to read. */
export const EXPOSED_HEADERS = 'accept-ranges, content-disposition, content-length, content-range';

export const PREFLIGHT_MAX_AGE_SECONDS = 600;

export type OriginDecision = 'no-origin' | 'same-origin' | 'allowed' | 'denied';
