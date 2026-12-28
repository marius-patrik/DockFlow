const SECRET_KEY =
  /token|password|passwd|secret|credential|keychain|vault|session|passkey|private[-_]?key|api[-_]?key/i;

/** Secret-looking local keys never enter a backup export or a restore. */
export function isSecretBackupKey(key: string): boolean {
  return SECRET_KEY.test(key);
}
