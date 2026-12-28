import { Settings } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import { bindingLabel, useKeybindingsVersion } from '@/lib/keybindings';
import { openPanel } from '@/lib/layout';
import { useSetting } from '@/lib/settings';
import { isShellElementPlaced, type ShellRegionId } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

export type SettingsButtonLocation = 'statusbar' | 'header' | 'account' | 'hidden';

export function useSettingsButtonLocation(): SettingsButtonLocation {
  const location = useSetting<string>('general.settingsButtonLocation');
  return location === 'statusbar' || location === 'header' || location === 'hidden'
    ? location
    : 'account';
}

/** Settings item inside the account dropdown (= account, signed in). */
function useSettingsElementPlaced(): boolean {
  return useAppStore(
    (state) =>
      state.shellLayoutCustomized && isShellElementPlaced(state.shellLayout, 'settings-button'),
  );
}

export function AccountSettingsItem() {
  const location = useSettingsButtonLocation();
  const placed = useSettingsElementPlaced();
  useKeybindingsVersion();
  if (placed || location !== 'account') return null;
  return (
    <DropdownMenuItem onClick={() => openPanel('settings')}>
      <Settings size={16} className="text-muted-foreground" /> Settings
      <span className="ml-auto text-xs text-muted-foreground">
        {bindingLabel('general.settings')}
      </span>
    </DropdownMenuItem>
  );
}

/** Settings button beside Sign in (= account, signed out). */
export function SignedOutSettingsButton() {
  const location = useSettingsButtonLocation();
  const placed = useSettingsElementPlaced();
  if (placed) return null;
  if (location !== 'account') return null;
  return (
    <SidebarMenuButton size="sm" tooltip="Settings" onClick={() => openPanel('settings')}>
      <Settings size={16} className="text-muted-foreground" />
      <span>Settings</span>
    </SidebarMenuButton>
  );
}

/** Settings button as a shell-layout element for any region. */
export function ShellSettingsButton({ region }: { region: ShellRegionId }) {
  useKeybindingsVersion();
  if (region === 'sidebar') {
    return (
      <SidebarMenuButton size="sm" tooltip="Settings" onClick={() => openPanel('settings')}>
        <Settings size={16} />
        <span>Settings</span>
      </SidebarMenuButton>
    );
  }
  return (
    <Tip
      content="Settings"
      shortcut={bindingLabel('general.settings')}
      side={region === 'statusbar' ? 'top' : 'bottom'}
    >
      <Button
        variant="ghost"
        size="icon"
        className="size-7"
        aria-label="Settings"
        onClick={() => openPanel('settings')}
      >
        <Settings size={16} className="size-4" />
      </Button>
    </Tip>
  );
}
      <Settings size={16} /> Settings
    <SidebarMenuButton tooltip="Settings" onClick={() => openPanel('settings')}>
      <Settings size={16} />
      <SidebarMenuButton tooltip="Settings" onClick={() => openPanel('settings')}>
        <Settings className="size-4" />
import { DropdownMenuItem, DropdownMenuShortcut } from '@/components/ui/dropdown-menu';
      <Settings className="text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">Settings</span>
      {bindingLabel('general.settings') ? (
        <DropdownMenuShortcut>{bindingLabel('general.settings')}</DropdownMenuShortcut>
      ) : null}
      <Settings className="text-muted-foreground" />
        <Settings />
