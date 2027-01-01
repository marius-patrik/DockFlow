import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerStorage } from './remote-server-registry-key';

export function defaultStorage(): RemoteServerStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (error) {
    ignoreCaughtError(
      'open remote server storage',
      error,
      'private-mode storage refusal leaves the registry in-memory only',
    );
    return null;
  }
}
