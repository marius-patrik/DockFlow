import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { FormRecoveryStorage } from './form-recovery-storage';

export function defaultStorage(): FormRecoveryStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch (error) {
    ignoreCaughtError(
      'open form recovery storage',
      error,
      'private-mode storage refusal disables form recovery',
    );
    return null;
  }
}
