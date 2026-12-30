import { ROLE_ACTIONS, type ShareAction, type ShareLink } from './collaboration';

export function canPerform(
  link: ShareLink,
  action: ShareAction,
  now: number,
  opts: { isGuest?: boolean; passwordVerified?: boolean } = {},
): boolean {
  if (link.expiresAt !== null && link.expiresAt <= now) return false;
  if (opts.isGuest && !link.guestAllowed) return false;
  if (link.passwordVerifier && !opts.passwordVerified) return false;
  if (action === 'share') return false; // resharing is owner-only, never via link
  return ROLE_ACTIONS[link.role].includes(action);
}
