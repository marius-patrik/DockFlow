import type { RemoteServerStorage } from '../remote-server-store';
import { defaultStorage } from './known-host-keys-default-storage';
import { save } from './known-host-keys-save';
import { loadKnownHostKeys } from './load-known-host-keys';

/** Explicit un-trust (server removed / key rotated out of band). */
export function forgetKnownHostKey(
  serverId: string,
  storage: RemoteServerStorage | null = defaultStorage(),
): boolean {
  const keys = loadKnownHostKeys(storage);
  const next = keys.filter((key) => key.serverId !== serverId);
  return next.length === keys.length ? true : save(next, storage);
}
