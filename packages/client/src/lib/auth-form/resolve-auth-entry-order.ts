export type AuthEntryOrder = 'passkey-first' | 'email-first' | 'email-only';

/**
 * Sign-in entry order (UX §17): passkey first where the server and
 * browser support it, email/password always present as the graceful
 * fallback. `auth.preferPasskey` off restores email-first with the
 * passkey as a secondary action; sign-up is always email-first.
 */
export function resolveAuthEntryOrder(input: {
  passkeyEnabled: boolean;
  preferPasskey: boolean;
  mode: 'sign-in' | 'sign-up';
}): AuthEntryOrder {
  if (!input.passkeyEnabled || input.mode === 'sign-up') return 'email-only';
  return input.preferPasskey ? 'passkey-first' : 'email-first';
}
