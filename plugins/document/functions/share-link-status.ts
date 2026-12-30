import type { ShareLink } from './collaboration';

export function shareLinkStatus(
  link: ShareLink,
  now: number,
): 'active' | 'expired' | 'password-required' {
  if (link.expiresAt !== null && link.expiresAt <= now) return 'expired';
  if (link.passwordVerifier) return 'password-required';
  return 'active';
}
