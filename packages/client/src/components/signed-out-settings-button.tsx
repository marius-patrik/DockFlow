import { Settings } from '@/components/AnimatedIcon';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import { openPanel } from '@/lib/layout';
import { useSettingsElementPlaced } from './SettingsButton-use-settings-element-placed';
import { useSettingsButtonLocation } from './use-settings-button-location';

/** Settings button beside Sign in (= account, signed out). */
export function SignedOutSettingsButton() {
  const location = useSettingsButtonLocation();
  const placed = useSettingsElementPlaced();
  if (placed) return null;
  if (location !== 'account') return null;
  return (
    <SidebarMenuButton size="sm" tooltip="Preferences" onClick={() => openPanel('settings')}>
      <Settings className="size-4 text-muted-foreground" />
      <span>Preferences</span>
    </SidebarMenuButton>
  );
}
