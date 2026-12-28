/** Inline confirm-password validation for sign-up; null means valid.
 * Returns a stable code so the UI renders it in the active locale
 * (`authForm.repeatPassword` / `authForm.passwordsDoNotMatch`). */
export type AuthConfirmPasswordError = 'required' | 'mismatch';

export function validateAuthConfirmPassword(
  password: string,
  confirm: string,
): AuthConfirmPasswordError | null {
  if (!confirm) return 'required';
  if (confirm !== password) return 'mismatch';
  return null;
}
