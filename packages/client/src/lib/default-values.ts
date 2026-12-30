import { SETTING_DEFAULTS } from '@/lib/settings-defaults';
import type { SettingsValues } from './settings-values';

export function defaultValues(): SettingsValues {
  return { ...SETTING_DEFAULTS };
}
