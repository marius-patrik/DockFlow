import { INVITE_TOKEN_PREFIX, pendingInviteToken } from './pending-invite-token';
import { setPendingInviteToken } from './set-pending-invite-token';

/**
 * Capture `?invite=` from the current URL into session storage and
 * strip it from the address bar so the token does not linger in
 * history or screenshots. Returns the pending token (newly captured
 * or already stored).
 */
export function captureInviteFromUrl(): string | null {
  try {
    const url = new URL(window.location.href);
    const token = url.searchParams.get('invite')?.trim();
    if (token?.startsWith(INVITE_TOKEN_PREFIX)) {
      setPendingInviteToken(token);
      url.searchParams.delete('invite');
      window.history.replaceState(null, '', url.toString());
      return token;
    }
  } catch {
    // Non-browser or opaque URL: nothing to capture.
  }
  return pendingInviteToken();
}
