import { saveLocalSettings } from '@/lib/save-local-settings';
import { recordSettingsHistory } from '@/lib/settings-history/record-settings-history';
import type { SettingsValues } from '@/lib/settings-values';
import { applySettings } from './apply-settings';
import { settingsState } from './settings';

/**
 * Patch settings values (pinned panels, keybindings, …): persist locally,
 * apply live, and notify subscribers — the shell syncs to the account.
 */
export function updateSettingsValues(patch: SettingsValues): SettingsValues {
  const next = { ...settingsState.currentValues, ...patch };
  recordSettingsHistory(settingsState.currentValues, next, 'app');
  saveLocalSettings(next, new Date().toISOString());
  applySettings(next);
  return next;
}
