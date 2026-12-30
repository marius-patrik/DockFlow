import type { FormRecoveryStorage } from './form-recovery-storage';
import { defaultStorage } from './form-recovery-storage-default-storage';
import { loadFormRecovery } from './load-form-recovery';
import { saveFormRecovery } from './save-form-recovery';
import { upsertFormRecovery } from './upsert-form-recovery';

/**
 * Read-modify-write one form against storage, so two forms cannot
 * clobber each other's entries. Empty/secret-only fields clear the
 * entry. Returns the fields now stored for `formId`.
 */
export function writeFormRecovery(
  formId: string,
  fields: Record<string, string>,
  now: number = Date.now(),
  storage: FormRecoveryStorage | null = defaultStorage(),
): Record<string, string> {
  const next = upsertFormRecovery(loadFormRecovery(now, storage), formId, fields, now);
  saveFormRecovery(next, storage);
  return next[formId]?.fields ?? {};
}
