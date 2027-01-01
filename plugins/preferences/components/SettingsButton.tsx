import { Settings, Sparkles } from '@dockflow/lib/components/AnimatedIcon';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { DropdownMenuItem, DropdownMenuShortcut } from '@dockflow/lib/components/ui/dropdown-menu';
import { SidebarMenuButton } from '@dockflow/lib/components/ui/sidebar';
import { bindingLabel, useKeybindingsVersion } from '@dockflow/lib/keybindings';
import { requestSettingsTab } from '@dockflow/lib/palette/settings-tab-request';
import { useSetting } from '@dockflow/lib/settings';
import { isShellElementPlaced, type ShellRegionId } from '@dockflow/lib/shell-layout';
import { getPreferencesHost } from './preferences-host/get-preferences-host';

export type SettingsButtonLocation = 'statusbar' | 'header' | 'account' | 'hidden';

export function useSettingsButtonLocation(): SettingsButtonLocation {
  const location = useSetting<string>('general.settingsButtonLocation');
  return location === 'statusbar' || location === 'header' || location === 'hidden'
    ? location
    : 'account';
}

/** Settings item inside the account dropdown (= account, signed in). */
function useSettingsElementPlaced(): boolean {
  const { config, customized } = getPreferencesHost().useShellLayoutState();
  return customized && isShellElementPlaced(config, 'settings-button');
}

export function AccountSettingsItem() {
  const location = useSettingsButtonLocation();
  const placed = useSettingsElementPlaced();
  useKeybindingsVersion();
  if (placed || location !== 'account') return null;
  return (
    <DropdownMenuItem onClick={() => getPreferencesHost().openPanel('settings')}>
      <Settings className="size-4 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">Preferences</span>
      {bindingLabel('general.settings') ? (
        <DropdownMenuShortcut>{bindingLabel('general.settings')}</DropdownMenuShortcut>
      ) : null}
    </DropdownMenuItem>
  );
}

/**
 * Appearance item inside the account dropdown: opens the one Settings
 * app at its Appearance section. Without this entry (and the default
 * pin) appearance settings were reachable only by deep link / omnibar
 * search — with the default layout's sidebar collapsed completely
 * there was no visible way in.
 */
export function AccountAppearanceItem() {
  return (
    <DropdownMenuItem
      onClick={() => {
        requestSettingsTab('section:appearance');
        getPreferencesHost().openPanel('settings');
      }}
    >
      <Sparkles className="size-4 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">Appearance</span>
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
    <SidebarMenuButton
      size="sm"
      tooltip="Preferences"
      onClick={() => getPreferencesHost().openPanel('settings')}
    >
      <Settings className="size-4 text-muted-foreground" />
      <span>Preferences</span>
    </SidebarMenuButton>
  );
}

/** Settings button as a shell-layout element for any region. */
export function ShellSettingsButton({ region }: { region: ShellRegionId }) {
  useKeybindingsVersion();
  if (region === 'sidebar') {
    return (
      <SidebarMenuButton
        size="sm"
        tooltip="Preferences"
        onClick={() => getPreferencesHost().openPanel('settings')}
      >
        <Settings className="size-4" />
        <span>Preferences</span>
      </SidebarMenuButton>
    );
  }
  return (
    <Tip
      content="Preferences"
      shortcut={bindingLabel('general.settings')}
      side={region === 'statusbar' ? 'top' : 'bottom'}
    >
      <Button
        variant="ghost"
        size="icon"
        className="size-7"
        aria-label="Preferences"
        onClick={() => getPreferencesHost().openPanel('settings')}
      >
        <Settings className="size-4" />
      </Button>
    </Tip>
  );
}
