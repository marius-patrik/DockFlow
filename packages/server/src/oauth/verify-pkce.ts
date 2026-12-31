import { createHash, timingSafeEqual } from 'node:crypto';

/** PKCE S256 challenge for a verifier (RFC 7636). */
export function pkceChallenge(verifier: string): string {
  return createHash('sha256').update(verifier).digest('base64url');
}

/**
 * Verify a PKCE code_verifier against the stored S256 challenge.
 * Verifier shape is checked first (43–128 unreserved chars); the
 * comparison is constant-time. Plain method is never accepted.
 */
export function verifyPkce(verifier: string, challenge: string): boolean {
  if (!/^[A-Za-z0-9\-._~]{43,128}$/.test(verifier)) return false;
  const actual = Buffer.from(pkceChallenge(verifier));
  const expected = Buffer.from(challenge);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}
