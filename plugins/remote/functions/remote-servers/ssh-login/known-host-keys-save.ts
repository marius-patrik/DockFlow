import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerStorage } from '../remote-server-store';
import { KNOWN_HOST_KEYS_KEY, type KnownHostKey } from './known-host-keys';
import { normalize } from './known-host-keys-normalize';

export function save(keys: KnownHostKey[], storage: RemoteServerStorage | null): boolean {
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
