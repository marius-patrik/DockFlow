import {
  FORM_RECOVERY_MAX_AGE_MS,
  FORM_RECOVERY_MAX_ENTRIES,
  FORM_RECOVERY_MAX_FIELDS,
  FORM_RECOVERY_MAX_VALUE_CHARS,
  type FormRecoveryMap,
} from './form-recovery-types';
import { isRecoverableField } from './is-recoverable-field';

/**
 * Junk-tolerant parse of the stored recovery map: entries that are
 * expired, malformed or empty after dropping secret-named and
 * blank fields are removed, values are capped, and only the most
 * recent forms survive. Stored data is untrusted (older builds,
 * hand edits, quota-truncated writes).
 */
export function parseFormRecovery(raw: unknown, now: number): FormRecoveryMap {
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) return {};
  const entries: [string, { fields: Record<string, string>; updatedAt: number }][] = [];
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!id || typeof value !== 'object' || value === null) continue;
    const { fields, updatedAt } = value as { fields?: unknown; updatedAt?: unknown };
    if (typeof fields !== 'object' || fields === null || Array.isArray(fields)) continue;
    if (typeof updatedAt !== 'number' || !Number.isFinite(updatedAt) || updatedAt <= 0) continue;
    if (now - updatedAt > FORM_RECOVERY_MAX_AGE_MS) continue;
    const kept: Record<string, string> = {};
    for (const [name, fieldValue] of Object.entries(fields as Record<string, unknown>)) {
      if (Object.keys(kept).length >= FORM_RECOVERY_MAX_FIELDS) break;
      if (!isRecoverableField(name)) continue;
      if (typeof fieldValue !== 'string' || fieldValue.trim() === '') continue;
      kept[name] = fieldValue.slice(0, FORM_RECOVERY_MAX_VALUE_CHARS);
    }
    if (Object.keys(kept).length === 0) continue;
    entries.push([id, { fields: kept, updatedAt }]);
  }
  entries.sort((a, b) => b[1].updatedAt - a[1].updatedAt);
  return Object.fromEntries(entries.slice(0, FORM_RECOVERY_MAX_ENTRIES));
}
