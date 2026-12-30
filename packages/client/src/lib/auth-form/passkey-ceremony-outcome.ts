/**
 * Passkey ceremony outcome classification (TODO row 150).
 *
 * A cancelled or timed-out WebAuthn ceremony is the user changing
 * their mind, not an error state: enrol and sign-in return silently
 * to the form (`.agents/notes/requirements/passkeys.md`). Real failures
 * (server rejection, duplicate credential, network) surface honest
 * copy. Pure over the Better Auth error shape so it is unit-testable
 * without a browser or an authenticator.
 */
export interface PasskeyCeremonyError {
  code?: string | undefined;
  message?: string | undefined;
  status?: number | undefined;
}

/** i18n key suffix under `accountSecurity.passkeyError.` for the failure. */
export type PasskeyCeremonyMessageKey =
  | 'alreadyRegistered'
  | 'notRegistered'
  | 'challengeExpired'
  | 'rateLimited'
  | 'enrolFailed'
  | 'signInFailed';

export type PasskeyCeremonyOutcome =
  | { kind: 'cancelled' }
  | { kind: 'failed'; message: string; messageKey: PasskeyCeremonyMessageKey };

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
  'ceremony_aborted',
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
  if (
    code.includes('already') ||
    code.includes('previously_registered') ||
    message.includes('already registered') ||
    message.includes('previously registered')
  ) {
    return {
      kind: 'failed',
      message: 'That passkey is already registered on this account.',
      messageKey: 'alreadyRegistered',
    };
  }
  // The credential exists on the device but this server has no record
  // of it (enrolled against another origin/account, or deleted): the
  // fix is email sign-in, then enrol from Sign-in security here.
  if (code.includes('passkey_not_found') || message.includes('passkey not found')) {
    return {
      kind: 'failed',
      message:
        'That passkey is not registered on this server. Sign in with email, then add it in Sign-in security.',
      messageKey: 'notRegistered',
    };
  }
  if (code.includes('challenge_not_found') || message.includes('challenge not found')) {
    return {
      kind: 'failed',
      message: 'That passkey attempt expired. Try again.',
      messageKey: 'challengeExpired',
    };
  }
  if (error?.status === 429 || code.includes('rate') || message.includes('too many')) {
    return {
      kind: 'failed',
      message: 'Too many attempts. Wait a minute, then try again.',
      messageKey: 'rateLimited',
    };
  }
  return {
    kind: 'failed',
    message:
      action === 'enrol'
        ? 'Passkey was not added. Try again, or use a different authenticator.'
        : 'Passkey sign-in was not accepted. Try again or use email.',
    messageKey: action === 'enrol' ? 'enrolFailed' : 'signInFailed',
  };
}
