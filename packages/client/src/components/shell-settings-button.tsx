import { Settings } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import { bindingLabel } from '@/lib/binding-label';
import { openPanel } from '@/lib/layout';
import type { ShellRegionId } from '@/lib/shell-layout';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';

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
