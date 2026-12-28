import { Settings, Sparkles } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { DropdownMenuItem, DropdownMenuShortcut } from '@/components/ui/dropdown-menu';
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
      <Settings className="size-4 text-muted-foreground" />
      <span className="min-w-0 flex-1 truncate">Preferences</span>
      {bindingLabel('general.settings') ? (
        <DropdownMenuShortcut>{bindingLabel('general.settings')}</DropdownMenuShortcut>
      ) : null}
    </DropdownMenuItem>
  );
}

/**
 * Appearance item inside the account dropdown. Appearance owns every
 * appearance setting; without this entry (and the default pin) the
 * panel was reachable only by deep link / omnibar search — with the
 * default layout's sidebar collapsed completely there was no visible
 * way in.
 */
export function AccountAppearanceItem() {
  return (
    <DropdownMenuItem onClick={() => openPanel('appearance')}>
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
    <SidebarMenuButton size="sm" tooltip="Preferences" onClick={() => openPanel('settings')}>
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
      <SidebarMenuButton size="sm" tooltip="Preferences" onClick={() => openPanel('settings')}>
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
        onClick={() => openPanel('settings')}
      >
        <Settings className="size-4" />
      </Button>
    </Tip>
  );
}
