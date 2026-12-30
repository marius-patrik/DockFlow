import type { FormRecoveryStorage } from './form-recovery-storage';
import { defaultStorage } from './form-recovery-storage-default-storage';
import { formRecoveryStorageKey } from './form-recovery-storage-key';
import type { FormRecoveryMap } from './form-recovery-types';

/** Persist the recovery map; quota/private-mode failures are silent. */
export function saveFormRecovery(
  map: FormRecoveryMap,
  storage: FormRecoveryStorage | null = defaultStorage(),
): void {
  if (!storage) return;
  try {
    if (Object.keys(map).length === 0) {
      storage.removeItem(formRecoveryStorageKey());
    } else {
      storage.setItem(formRecoveryStorageKey(), JSON.stringify(map));
    }
  } catch {
    // Recovery is a convenience, never a crash.
  }
}
