import type { SettingsValues } from '@/lib/settings-values';
import { settingsState } from './settings';

export function getSettingsValues(): SettingsValues {
  return settingsState.currentValues;
}
