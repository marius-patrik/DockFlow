import { accountMirrorKey } from '@dockflow/lib/account-epoch';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { FORM_RECOVERY_STORAGE_KEY, type FormRecoveryMap } from './form-recovery-types';
import { parseFormRecovery } from './parse-form-recovery';
import { upsertFormRecovery } from './upsert-form-recovery';

/** Minimal storage surface, injectable for tests. */
export interface FormRecoveryStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem: (key: string) => void;
}

function defaultStorage(): FormRecoveryStorage | null {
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

/**
 * Account-scoped storage key: an account switch never surfaces the
 * previous account's recovered form input.
 */
export function formRecoveryStorageKey(userId?: string | null): string {
  return userId === undefined
    ? accountMirrorKey(FORM_RECOVERY_STORAGE_KEY)
    : accountMirrorKey(FORM_RECOVERY_STORAGE_KEY, userId);
}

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

/** The recovered fields for one form ({} when none or expired). */
export function readFormRecovery(
  formId: string,
  now: number = Date.now(),
  storage: FormRecoveryStorage | null = defaultStorage(),
): Record<string, string> {
  return loadFormRecovery(now, storage)[formId]?.fields ?? {};
}
