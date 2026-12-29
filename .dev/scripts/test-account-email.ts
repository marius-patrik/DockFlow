/**
 * Allowlist for test-account cleanup (TODO row 50): an account is a
 * deletable test account only when its email is on a reserved example
 * domain (RFC 2606) or carries an explicit e2e/test marker on such a
 * domain. Real domains never match, so cleanup can never select a
 * real user by accident.
 */
const RESERVED_DOMAINS = new Set(['example.com', 'example.net', 'example.org', 'example.eu']);

export function isTestAccountEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  const at = normalized.lastIndexOf('@');
  if (at <= 0) return false;
  const domain = normalized.slice(at + 1);
  return RESERVED_DOMAINS.has(domain);
}
