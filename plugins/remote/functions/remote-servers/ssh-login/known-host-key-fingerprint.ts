import type { RemoteServerStorage } from '../remote-server-store';
import { defaultStorage } from './known-host-keys-default-storage';
import { loadKnownHostKeys } from './load-known-host-keys';

export function knownHostKeyFingerprint(
  serverId: string,
  storage: RemoteServerStorage | null = defaultStorage(),
): string | null {
  return loadKnownHostKeys(storage).find((key) => key.serverId === serverId)?.fingerprint ?? null;
}
