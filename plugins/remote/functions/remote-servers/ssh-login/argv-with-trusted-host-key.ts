/**
 * Argv for the one retry after TOFU trust was decided in
 * decide-host-key-trust (user confirmed the exact fingerprint, or it
 * matches the persisted one): OpenSSH may now record the key
 * (accept-new). Callers must never apply this to an unconfirmed or
 * mismatched fingerprint. Everything else in the argv is untouched.
 */
export function argvWithTrustedHostKey(argv: string[]): string[] {
  return argv.map((arg) =>
    arg.startsWith('StrictHostKeyChecking=') ? 'StrictHostKeyChecking=accept-new' : arg,
  );
}
