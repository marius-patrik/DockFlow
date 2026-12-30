import { useSetting } from '@/lib/use-setting';
import type { SettingsButtonLocation } from './SettingsButton';

export function useSettingsButtonLocation(): SettingsButtonLocation {
  const location = useSetting<string>('general.settingsButtonLocation');
  return location === 'statusbar' || location === 'header' || location === 'hidden'
    ? location
    : 'account';
}
