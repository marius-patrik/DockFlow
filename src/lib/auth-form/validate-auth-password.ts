/** Better Auth's minimum password length, stated inline on sign-up. */
export const AUTH_PASSWORD_MIN_LENGTH = 8;

/**
 * Inline password validation; null means valid. Sign-in only requires
 * a value, so a legacy password that predates a length rule is never
 * blocked client-side — the server decides.
 */
export function validateAuthPassword(
  password: string,
  mode: 'sign-in' | 'sign-up',
): string | null {
  if (!password) return 'Enter your password.';
  if (mode === 'sign-up' && password.length < AUTH_PASSWORD_MIN_LENGTH) {
    return `Use at least ${AUTH_PASSWORD_MIN_LENGTH} characters.`;
  }
  return null;
}
