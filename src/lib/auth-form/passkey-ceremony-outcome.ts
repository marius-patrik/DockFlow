/**
 * Passkey ceremony outcome classification (TODO row 150).
 *
 * A cancelled or timed-out WebAuthn ceremony is the user changing
 * their mind, not an error state: enrol and sign-in return silently
 * to the form (`.agents/notes/plans/passkeys.md`). Real failures
 * (server rejection, duplicate credential, network) surface honest
 * copy. Pure over the Better Auth error shape so it is unit-testable
 * without a browser or an authenticator.
 */
export interface PasskeyCeremonyError {
  code?: string | undefined;
  message?: string | undefined;
  status?: number | undefined;
}

export type PasskeyCeremonyOutcome =
  | { kind: 'cancelled' }
  | { kind: 'failed'; message: string };

const CANCELLED_MARKERS = [
  'notallowederror',
  'aborterror',
  'not allowed',
  'cancelled',
  'canceled',
  'timed out',
  'timeout',
  'user cancelled',
  'operation was aborted',
];

export function passkeyCeremonyOutcome(
  error: PasskeyCeremonyError | null | undefined,
  action: 'enrol' | 'sign-in',
): PasskeyCeremonyOutcome {
  const code = (error?.code ?? '').toLowerCase();
  const message = (error?.message ?? '').toLowerCase();
  // Better Auth surfaces a dismissed browser ceremony as a 400 with
  // the WebAuthn DOMException name in code/message.
  if (
    CANCELLED_MARKERS.some((marker) => code.includes(marker) || message.includes(marker)) ||
    (action === 'sign-in' && error?.status === 400 && !code && !message)
  ) {
    return { kind: 'cancelled' };
  }
  if (code.includes('already') || message.includes('already registered')) {
    return {
      kind: 'failed',
      message: 'That passkey is already registered on this account.',
    };
  }
  if (error?.status === 429 || code.includes('rate') || message.includes('too many')) {
    return { kind: 'failed', message: 'Too many attempts. Wait a minute, then try again.' };
  }
  return {
    kind: 'failed',
    message:
      action === 'enrol'
        ? 'Passkey was not added. Try again, or use a different authenticator.'
        : 'Passkey sign-in was not accepted. Try again or use email.',
  };
}
