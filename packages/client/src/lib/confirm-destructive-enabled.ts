import { settingsState } from './settings';

/** Whether destructive actions must ask first (general.confirmDestructive). */
export function confirmDestructiveEnabled(): boolean {
  return settingsState.currentValues['general.confirmDestructive'] !== false;
}
