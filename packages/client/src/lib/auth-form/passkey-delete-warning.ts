/** Deleting the last passkey needs an explicit confirm naming the
 * fallback that remains, so nobody locks themselves out silently. */
export function passkeyDeleteWarning(input: {
  passkeyCount: number;
  twoFactorEnabled: boolean;
}): string {
  if (input.passkeyCount > 1) return 'Delete this passkey?';
  return input.twoFactorEnabled
    ? 'Delete your only passkey? Email, password and your authenticator code still sign you in.'
    : 'Delete your only passkey? Email and password still sign you in.';
}
