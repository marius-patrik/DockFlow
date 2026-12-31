import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { ChipStorage } from '@dockflow/lib/context-chips/persisted-chips-storage';

export function defaultStorage(): ChipStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (error) {
    ignoreCaughtError(
      'open chip storage',
      error,
      'private-mode storage refusal leaves chips in-memory only',
    );
    return null;
  }
}
