/**
 * Deep-link to one Settings field from anywhere (command palette, setup
 * checklist): the request survives the Settings panel mounting later via
 * sessionStorage, and reaches an already-open panel via a window event.
 */
export interface SettingsFieldRequest {
  /** Optional: surfaces deep-linking from a context menu know only the
   * key they own; the panel resolves the owning section. */
  sectionId?: string;
  fieldKey: string;
}

const STORAGE_KEY = 'dockflow.pendingSettingsField';
export const SETTINGS_FIELD_EVENT = 'dockflow:settings-field';

export function requestSettingsField(request: SettingsFieldRequest): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(request));
  } catch {
    // Event below still covers the already-open case.
  }
  window.dispatchEvent(new CustomEvent(SETTINGS_FIELD_EVENT, { detail: request }));
}

export function consumePendingSettingsField(): SettingsFieldRequest | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(STORAGE_KEY);
    const parsed = JSON.parse(raw) as SettingsFieldRequest;
    return parsed.fieldKey ? parsed : null;
  } catch {
    // sessionStorage unavailable (private mode): no pending request to consume.
    return null;
  }
}
