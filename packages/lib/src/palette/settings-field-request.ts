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

export const PENDING_SETTINGS_FIELD_KEY = 'dockflow.pendingSettingsField';
export const SETTINGS_FIELD_EVENT = 'dockflow:settings-field';

export function requestSettingsField(request: SettingsFieldRequest): void {
  try {
    sessionStorage.setItem(PENDING_SETTINGS_FIELD_KEY, JSON.stringify(request));
  } catch {
    // Event below still covers the already-open case.
  }
  window.dispatchEvent(new CustomEvent(SETTINGS_FIELD_EVENT, { detail: request }));
}
