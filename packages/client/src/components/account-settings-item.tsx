import { Settings } from '@/components/AnimatedIcon';
import { DropdownMenuItem, DropdownMenuShortcut } from '@/components/ui/dropdown-menu';
import { bindingLabel } from '@/lib/binding-label';
import { openPanel } from '@/lib/layout';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';
import { useSettingsElementPlaced } from './SettingsButton-use-settings-element-placed';
import { useSettingsButtonLocation } from './use-settings-button-location';

export function AccountSettingsItem() {
  const location = useSettingsButtonLocation();
  const placed = useSettingsElementPlaced();
  useKeybindingsVersion();
  if (placed || location !== 'account') return null;
  return (
    <DropdownMenuItem onClick={() => openPanel('settings')}>
      <Settings className="size-4 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">Preferences</span>
      {bindingLabel('general.settings') ? (
        <DropdownMenuShortcut>{bindingLabel('general.settings')}</DropdownMenuShortcut>
      ) : null}
    </DropdownMenuItem>
  );
}
