/**
 * Honest copy for a failed account password change (UX §17): a wrong
 * current password, an account with no password credential (social /
 * passkey-only sign-in), and everything else each name the next step
 * instead of surfacing the raw server message. Returns a stable code
 * so the dialog renders it in the active locale.
 */
export type ChangePasswordFailure = 'wrong-current' | 'no-password' | 'failed';

export function changePasswordErrorMessage(
  error:
    | {
        code?: string | undefined;
        message?: string | undefined;
        status?: number | undefined;
      }
    | null
    | undefined,
): ChangePasswordFailure {
  const code = (error?.code ?? '').toLowerCase();
  const message = (error?.message ?? '').toLowerCase();
  if (
    code.includes('credential_account_not_found') ||
    message.includes('credential account not found') ||
    message.includes('no password')
  ) {
    return 'no-password';
  }
  if (
    code.includes('invalid_password') ||
    message.includes('invalid password') ||
    message.includes('current password') ||
    error?.status === 401
  ) {
    return 'wrong-current';
  }
  return 'failed';
}
