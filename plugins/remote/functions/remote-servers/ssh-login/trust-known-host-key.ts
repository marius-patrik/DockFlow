import type { RemoteServerStorage } from '../remote-server-store';
import { FINGERPRINT } from './known-host-keys';
import { defaultStorage } from './known-host-keys-default-storage';
import { save } from './known-host-keys-save';
import { loadKnownHostKeys } from './load-known-host-keys';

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
