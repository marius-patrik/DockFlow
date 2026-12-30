import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { StorageLike } from './language-pack-registry';

export function defaultStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (error) {
    ignoreCaughtError(
      'open language pack storage',
      error,
      'private-mode storage refusal leaves packs unpersisted',
    );
    return null;
  }
}
