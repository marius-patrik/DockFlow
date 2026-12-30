import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import type { FormRecoveryStorage } from './form-recovery-storage';
import { defaultStorage } from './form-recovery-storage-default-storage';
import { formRecoveryStorageKey } from './form-recovery-storage-key';
import type { FormRecoveryMap } from './form-recovery-types';
import { parseFormRecovery } from './parse-form-recovery';

/** Load the current account's recovered forms; failure reads as none. */
export function loadFormRecovery(
  now: number = Date.now(),
  storage: FormRecoveryStorage | null = defaultStorage(),
): FormRecoveryMap {
  if (!storage) return {};
  try {
    const raw = storage.getItem(formRecoveryStorageKey());
    return raw === null ? {} : parseFormRecovery(JSON.parse(raw) as unknown, now);
  } catch (error) {
    ignoreCaughtError(
      'load form recovery',
      error,
      'junk or unreadable storage reads as no recovered input',
    );
    return {};
  }
}
