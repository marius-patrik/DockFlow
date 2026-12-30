import { PENDING_SETTINGS_FIELD_KEY, type SettingsFieldRequest } from './settings-field-request';

export function consumePendingSettingsField(): SettingsFieldRequest | null {
  try {
    const raw = sessionStorage.getItem(PENDING_SETTINGS_FIELD_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(PENDING_SETTINGS_FIELD_KEY);
    const parsed = JSON.parse(raw) as SettingsFieldRequest;
    return parsed.fieldKey ? parsed : null;
  } catch {
    // sessionStorage unavailable (private mode): no pending request to consume.
    return null;
  }
}
