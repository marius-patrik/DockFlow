import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { bindingLabel } from '@/lib/binding-label';
import type { ShellRegionId } from '@/lib/shell-layout';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';
import { SECONDARY_PANEL_ICONS } from './part-02';

export function EdgeAreaToggleElement({
  region,
  name,
  location,
  open,
  commandId,
  onToggle,
}: {
  region: ShellRegionId;
  /** e.g. 'secondary panel' / 'secondary sidebar' (lowercase, for labels). */
  name: string;
  location: keyof typeof SECONDARY_PANEL_ICONS;
  open: boolean;
  commandId: string;
  onToggle: () => void;
}) {
  useKeybindingsVersion();
  const shortcut = bindingLabel(commandId);
  const Icon = SECONDARY_PANEL_ICONS[location];
  const label = `${open ? 'Hide' : 'Show'} ${name} (${location})`;
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="h-7"
            tooltip={`${label}${shortcut ? ` (${shortcut})` : ''}`}
            isActive={open}
            aria-pressed={open}
            onClick={onToggle}
          >
            <Icon className="size-4" />
            <span>{name.charAt(0).toUpperCase() + name.slice(1)}</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return (
    <Tip content={label} shortcut={shortcut || undefined}>
      <Button
        variant="ghost"
        size="icon"
        data-highlight-active={open || undefined}
        className="size-7"
        aria-label={label}
        aria-pressed={open}
        onClick={onToggle}
      >
        <Icon className="size-4" />
      </Button>
    </Tip>
  );
}
