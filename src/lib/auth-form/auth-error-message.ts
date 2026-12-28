/**
 * Maps a Better Auth error to honest form copy. Sign-in failures never
 * reveal whether the account exists; network and rate-limit failures
 * say so and name the recovery. Unknown errors keep the server text.
 */
export function authErrorMessage(
  error:
    | { code?: string | undefined; message?: string | undefined; status?: number | undefined }
    | null
    | undefined,
  mode: 'sign-in' | 'sign-up',
): string {
  const code = (error?.code ?? '').toUpperCase();
  const message = (error?.message ?? '').toLowerCase();
  if (error?.status === 429 || code.includes('RATE') || message.includes('too many')) {
    return 'Too many attempts. Wait a minute, then try again.';
  }
  if (
    message.includes('fetch') ||
    message.includes('network') ||
    message.includes('failed to connect')
  ) {
    return 'Dockflow could not reach the server. Check your connection and try again.';
  }
  if (mode === 'sign-up') {
    if (
      code.includes('SIGNUP_CLOSED') ||
      code.includes('FAILED_TO_CREATE_USER') ||
      message.includes('sign-up is closed') ||
      message.includes('signup is closed')
    ) {
      return 'Sign-up is closed on this server — an account already exists. Sign in instead, or ask the server owner for an invite.';
    }
    if (code.includes('EXIST') || message.includes('already exists')) {
      return 'An account with this email already exists. Sign in instead.';
    }
    if (code.includes('PASSWORD') || message.includes('password')) {
      return 'That password was not accepted. Use at least 8 characters.';
    }
  } else if (
    code.includes('CREDENTIAL') ||
    code.includes('INVALID') ||
    message.includes('invalid') ||
    message.includes('not found') ||
    message.includes('incorrect')
  ) {
    return 'Email or password is incorrect. Check both and try again.';
  }
  return error?.message ?? 'Authentication failed. Try again.';
}
