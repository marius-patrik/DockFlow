import type { ShareLink } from './collaboration';

export function defaultShareLink(): ShareLink {
  return { role: 'view', expiresAt: null, passwordVerifier: null, guestAllowed: false };
}
