import { PENDING_SETTINGS_TAB_KEY } from './settings-tab-request';

export function consumePendingSettingsTab(): string | null {
  try {
    const pending = sessionStorage.getItem(PENDING_SETTINGS_TAB_KEY);
    if (pending) sessionStorage.removeItem(PENDING_SETTINGS_TAB_KEY);
    return pending;
  } catch {
    // sessionStorage unavailable (private mode): no pending request to consume.
    return null;
  }
}
