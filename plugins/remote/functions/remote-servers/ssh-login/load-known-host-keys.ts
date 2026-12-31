import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerStorage } from '../remote-server-store';
import { KNOWN_HOST_KEYS_KEY, type KnownHostKey } from './known-host-keys';
import { defaultStorage } from './known-host-keys-default-storage';
import { normalize } from './known-host-keys-normalize';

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
