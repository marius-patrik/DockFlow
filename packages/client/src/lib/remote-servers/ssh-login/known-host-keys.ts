/**
 * TOFU persistence: the host-key fingerprint the user confirmed for
 * one registry server, kept client-side next to the registry itself
 * (it must exist before any server is reachable). A fingerprint is
 * public material — no password, passphrase or private key is ever
 * stored here, and junk/secret-bearing records are dropped on read.
 *
 * This complements OpenSSH's own known_hosts: Dockflow remembers
 * which fingerprint the user trusted per server entry, so a later
 * different fingerprint is a hard mismatch even if known_hosts was
 * cleared, and removing a server can forget its trust explicitly.
 */
export const KNOWN_HOST_KEYS_KEY = 'dockflow.known-host-keys.v1';

export const FINGERPRINT = /^SHA256:[A-Za-z0-9+/]{20,}={0,2}$/;

export const MAX_KNOWN_HOST_KEYS = 50;

export interface KnownHostKey {
  serverId: string;
  fingerprint: string;
  /** SSH target the fingerprint was confirmed for (display/audit). */
  target: string | null;
  /** Epoch ms when the user confirmed it. */
  trustedAt: number;
}
