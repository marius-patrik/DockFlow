/** Inline confirm-password validation for sign-up; null means valid. */
export function validateAuthConfirmPassword(password: string, confirm: string): string | null {
  if (!confirm) return 'Repeat your password.';
  if (confirm !== password) return 'Passwords do not match.';
  return null;
}
