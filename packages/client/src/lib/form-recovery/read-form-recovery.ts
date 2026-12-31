import type { FormRecoveryStorage } from './form-recovery-storage';
import { defaultStorage } from './form-recovery-storage-default-storage';
import { loadFormRecovery } from './load-form-recovery';

/** The recovered fields for one form ({} when none or expired). */
export function readFormRecovery(
  formId: string,
  now: number = Date.now(),
  storage: FormRecoveryStorage | null = defaultStorage(),
): Record<string, string> {
  return loadFormRecovery(now, storage)[formId]?.fields ?? {};
}
