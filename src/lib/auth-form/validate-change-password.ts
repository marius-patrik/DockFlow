import { AUTH_PASSWORD_MIN_LENGTH } from './validate-auth-password';

/**
 * Account change-password validation (UX §17 security settings).
 * Returns stable codes so the dialog renders them in the active
 * locale; null per field means valid. The new password must differ
 * from the current one — re-setting the same password would claim a
 * security improvement that did not happen.
 */
export type ChangePasswordField = 'current' | 'next' | 'confirm';
export type ChangePasswordError =
  | 'current-required'
  | 'next-required'
  | 'next-too-short'
  | 'next-same-as-current'
  | 'confirm-required'
  | 'confirm-mismatch';

export function validateChangePassword(input: {
  currentPassword: string;
  newPassword: string;
  confirmPassword: string;
}): Partial<Record<ChangePasswordField, ChangePasswordError>> {
  const errors: Partial<Record<ChangePasswordField, ChangePasswordError>> = {};
  if (!input.currentPassword) errors.current = 'current-required';
  if (!input.newPassword) errors.next = 'next-required';
  else if (input.newPassword.length < AUTH_PASSWORD_MIN_LENGTH) errors.next = 'next-too-short';
  else if (input.currentPassword && input.newPassword === input.currentPassword) {
    errors.next = 'next-same-as-current';
  }
  if (!input.confirmPassword) errors.confirm = 'confirm-required';
  else if (input.confirmPassword !== input.newPassword) errors.confirm = 'confirm-mismatch';
  return errors;
}
