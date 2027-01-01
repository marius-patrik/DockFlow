/**
 * In-memory SSH credential for one user+host (.agents/requirements/remote-host-shell.md).
 * The secret comes from the client's unlocked Keychain vault, lives only
 * in this map (15 min TTL), and is materialised per spawn as a 0600 temp
 * key / SSH_ASKPASS helper that is deleted when the spawn ends. It is
 * never persisted, logged, or returned by any procedure.
 */
export interface HostCredential {
  kind: 'key' | 'password';
  secret: string;
  passphrase?: string | undefined;
}

export const TTL_MS = 15 * 60 * 1000;

export const store = new Map<string, { credential: HostCredential; expiresAt: number }>();

export interface MaterialisedCredential {
  /** Extra ssh argv (identity file / auth preferences). */
  args: string[];
  env: Record<string, string>;
  cleanup: () => Promise<void>;
}
