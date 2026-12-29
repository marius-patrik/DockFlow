/**
 * Generic form-input recovery (§12 crash/reload recovery): the text
 * fields of a form persist on this device, account-scoped, so a
 * reload, crash or accidental dialog close never loses typed input.
 * Secret-named fields never enter the store (see
 * `isRecoverableField`); a successful submit clears the entry so
 * submitted text never resurrects.
 */

export interface FormRecoveryEntry {
  fields: Record<string, string>;
  updatedAt: number;
}

/** Keyed by stable form id (`github-create:issue:owner/repo`, …). */
export type FormRecoveryMap = Record<string, FormRecoveryEntry>;

/** Base localStorage key; scoped per account via `accountMirrorKey`. */
export const FORM_RECOVERY_STORAGE_KEY = 'dockflow-form-recovery-v1';

/** A field value longer than this is truncated, never stored unbounded. */
export const FORM_RECOVERY_MAX_VALUE_CHARS = 20_000;

/** Fields kept per form; extra fields are dropped, not stored. */
export const FORM_RECOVERY_MAX_FIELDS = 32;

/** Only the most recent forms are kept; older ones are evicted. */
export const FORM_RECOVERY_MAX_ENTRIES = 20;

/** Recovered input older than a week is stale, not recovery. */
export const FORM_RECOVERY_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;
