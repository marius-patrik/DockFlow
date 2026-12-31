import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { RemoteServerStorage } from '../remote-server-store';

export function defaultStorage(): RemoteServerStorage | null {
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
