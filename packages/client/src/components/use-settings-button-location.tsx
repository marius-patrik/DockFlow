import type { SettingsButtonLocation } from '@dockflow/plugin-preferences/components/SettingsButton';
import { useSetting } from '@/lib/use-setting';

export function useSettingsButtonLocation(): SettingsButtonLocation {
  const location = useSetting<string>('general.settingsButtonLocation');
  return location === 'statusbar' || location === 'header' || location === 'hidden'
    ? location
    : 'account';
}
