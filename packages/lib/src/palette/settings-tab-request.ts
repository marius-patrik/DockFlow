/**
 * Deep-link to one Settings tab from anywhere (command palette, setup
 * checklist): the request survives the Settings panel mounting later via
 * sessionStorage, and reaches an already-open panel via a window event.
 * Same mechanism as `settings-field-request.ts`, one level up.
 */

export const PENDING_SETTINGS_TAB_KEY = 'dockflow.pendingSettingsTab';
export const SETTINGS_TAB_EVENT = 'dockflow:settings-tab';

export function requestSettingsTab(tab: string): void {
  try {
    sessionStorage.setItem(PENDING_SETTINGS_TAB_KEY, tab);
  } catch {
    // Event below still covers the already-open case.
  }
  window.dispatchEvent(new CustomEvent(SETTINGS_TAB_EVENT, { detail: tab }));
}
