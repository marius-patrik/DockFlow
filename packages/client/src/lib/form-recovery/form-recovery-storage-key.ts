import { accountMirrorKey } from '@/lib/account-mirror-key';
import { FORM_RECOVERY_STORAGE_KEY } from './form-recovery-types';

/**
 * Account-scoped storage key: an account switch never surfaces the
 * previous account's recovered form input.
 */
export function formRecoveryStorageKey(userId?: string | null): string {
  return userId === undefined
    ? accountMirrorKey(FORM_RECOVERY_STORAGE_KEY)
    : accountMirrorKey(FORM_RECOVERY_STORAGE_KEY, userId);
}
