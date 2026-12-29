/** Minimum vault password length, enforced by the keychain dialogs. */
export const VAULT_PASSWORD_MIN_LENGTH = 10;

/**
 * Vault change-password validation (UX §17): stable codes the dialog
 * renders inline in the active locale, replacing the silently
 * disabled submit that gave no reason. Null per field means valid.
 */
export type VaultPasswordField = 'next' | 'confirm';
export type VaultPasswordError =
  'next-required' | 'next-too-short' | 'confirm-required' | 'confirm-mismatch';

export function validateVaultPasswordChange(input: {
  newPassword: string;
  confirmPassword: string;
}): Partial<Record<VaultPasswordField, VaultPasswordError>> {
  const errors: Partial<Record<VaultPasswordField, VaultPasswordError>> = {};
  if (!input.newPassword) errors.next = 'next-required';
  else if (input.newPassword.length < VAULT_PASSWORD_MIN_LENGTH) errors.next = 'next-too-short';
  if (!input.confirmPassword) errors.confirm = 'confirm-required';
  else if (input.confirmPassword !== input.newPassword) errors.confirm = 'confirm-mismatch';
  return errors;
}
