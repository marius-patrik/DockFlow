import { accountMirrorKey } from '@/lib/account-mirror-key';
import { currentAccountId } from '@/lib/current-account-id';
import { LOCAL_KEY, type SettingsValues } from './settings-values';

export function saveLocalSettings(
  values: SettingsValues,
  updatedAt: string,
  userId: string | null = currentAccountId(),
): void {
  try {
    localStorage.setItem(
      accountMirrorKey(LOCAL_KEY, userId),
      JSON.stringify({ values, updatedAt }),
    );
    // An account-owned write retires the legacy unkeyed copy so a later
    // account can never claim stale values.
    if (userId) localStorage.removeItem(LOCAL_KEY);
  } catch {
    // Storage full/blocked: server copy (when signed in) still persists.
  }
}
