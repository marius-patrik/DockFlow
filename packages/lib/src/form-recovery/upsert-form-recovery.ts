import type { FormRecoveryMap } from './form-recovery-types';
import { parseFormRecovery } from './parse-form-recovery';

/**
 * Set one form's recovered fields. Secret-named and blank fields
 * are dropped by the parse; when nothing recoverable remains the
 * entry is removed — that is the submit/discard path, and it must
 * leave nothing behind that could resurrect. Returns a new map;
 * the input is never mutated.
 */
export function upsertFormRecovery(
  map: FormRecoveryMap,
  formId: string,
  fields: Record<string, string>,
  now: number,
): FormRecoveryMap {
  const next: FormRecoveryMap = { ...map, [formId]: { fields, updatedAt: now } };
  return parseFormRecovery(next, now);
}
