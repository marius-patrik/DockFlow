import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerStorage } from '../remote-server-store';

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

function defaultStorage(): RemoteServerStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (error) {
    ignoreCaughtError(
      'open known host key storage',
      error,
      'private-mode storage refusal leaves host keys unpersisted',
    );
    return null;
  }
}

function normalize(value: unknown): KnownHostKey[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const keys: KnownHostKey[] = [];
  for (const item of value) {
    if (!item || typeof item !== 'object') continue;
    const record = item as Record<string, unknown>;
    const { serverId, fingerprint, target, trustedAt } = record;
    if (typeof serverId !== 'string' || !serverId || serverId.length > 128) continue;
    if (typeof fingerprint !== 'string' || !FINGERPRINT.test(fingerprint)) continue;
    if (seen.has(serverId)) continue;
    seen.add(serverId);
    keys.push({
      serverId,
      fingerprint,
      target: typeof target === 'string' && target.length <= 256 ? target : null,
      trustedAt:
        typeof trustedAt === 'number' && Number.isFinite(trustedAt) && trustedAt > 0
          ? trustedAt
          : 0,
    });
    if (keys.length >= MAX_KNOWN_HOST_KEYS) break;
  }
  return keys;
}

export function loadKnownHostKeys(
  storage: RemoteServerStorage | null = defaultStorage(),
): KnownHostKey[] {
  if (!storage) return [];
  try {
    const raw = storage.getItem(KNOWN_HOST_KEYS_KEY);
    return raw ? normalize(JSON.parse(raw)) : [];
  } catch (error) {
    ignoreCaughtError(
      'load known host keys',
      error,
      'junk or unreadable storage reads as no trusted host keys, so confirmation is asked again',
    );
    return [];
  }
}

function save(keys: KnownHostKey[], storage: RemoteServerStorage | null): boolean {
  if (!storage) return false;
  try {
    storage.setItem(KNOWN_HOST_KEYS_KEY, JSON.stringify(normalize(keys)));
    return true;
  } catch (error) {
    ignoreCaughtError(
      'save known host keys',
      error,
      'the caller receives false and the fingerprint is re-confirmed next connect',
    );
    return false;
  }
}

export function knownHostKeyFingerprint(
  serverId: string,
  storage: RemoteServerStorage | null = defaultStorage(),
): string | null {
  return loadKnownHostKeys(storage).find((key) => key.serverId === serverId)?.fingerprint ?? null;
}

/**
 * Record a user-confirmed (or policy-accepted) fingerprint. Refuses
 * to overwrite a different stored fingerprint: re-trusting a changed
 * key requires forgetKnownHostKey first, out of band.
 */
export function trustKnownHostKey(
  input: { serverId: string; fingerprint: string; target?: string | null },
  storage: RemoteServerStorage | null = defaultStorage(),
  now: number = Date.now(),
): boolean {
  if (!FINGERPRINT.test(input.fingerprint)) return false;
  const keys = loadKnownHostKeys(storage);
  const existing = keys.find((key) => key.serverId === input.serverId);
  if (existing) return existing.fingerprint === input.fingerprint;
  return save(
    [
      ...keys,
      {
        serverId: input.serverId,
        fingerprint: input.fingerprint,
        target: input.target ?? null,
        trustedAt: now,
      },
    ],
    storage,
  );
}

/** Explicit un-trust (server removed / key rotated out of band). */
export function forgetKnownHostKey(
  serverId: string,
  storage: RemoteServerStorage | null = defaultStorage(),
): boolean {
  const keys = loadKnownHostKeys(storage);
  const next = keys.filter((key) => key.serverId !== serverId);
  return next.length === keys.length ? true : save(next, storage);
}
