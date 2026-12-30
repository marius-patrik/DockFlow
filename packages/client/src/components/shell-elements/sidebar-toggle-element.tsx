import { PanelLeft, PanelRight } from 'lucide-react';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from '@/components/ui/sidebar';
import { bindingLabel } from '@/lib/binding-label';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';
import { useSetting } from '@/lib/use-setting';
import type { ShellElementProps } from './part-01';

/** Sidebar toggle: PanelLeft when the sidebar sits left, PanelRight when
 *  it sits right (appearance.sidebarPosition, live) — same plain-lucide
 *  panel glyphs and same button geometry as the secondary panel toggle
 *  in each region (sidebar: h-7 menu row, icon-only + tooltip when
 *  collapsed; bar: size-7 icon button with Tip). */
export function SidebarToggleElement({ region }: ShellElementProps) {
  const { toggleSidebar, state } = useSidebar();
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');
  useKeybindingsVersion();
  const shortcut = bindingLabel('view.toggle-sidebar');
  const Icon = sidebarPosition === 'right' ? PanelRight : PanelLeft;
  const label = `${state === 'collapsed' ? 'Show' : 'Hide'} sidebar`;
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="h-7"
            tooltip={`${label}${shortcut ? ` (${shortcut})` : ''}`}
            aria-label="Toggle sidebar"
            onClick={toggleSidebar}
          >
            <Icon className="size-4" />
            <span>Toggle sidebar</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return (
    <Tip content={label} shortcut={shortcut || undefined}>
      <Button
        data-sidebar="trigger"
        data-slot="sidebar-trigger"
        variant="ghost"
        size="icon"
        data-highlight-active={state !== 'collapsed' || undefined}
        className={`size-7 text-(--titlebar-foreground) hover:bg-(--shell-accent) hover:text-(--shell-accent-foreground) ${
          state !== 'collapsed' ? 'bg-(--shell-accent) text-(--shell-accent-foreground)' : ''
        }`}
        aria-label={label}
        aria-pressed={state !== 'collapsed'}
        onClick={toggleSidebar}
      >
        <Icon className="size-4" />
        <span className="sr-only">Toggle Sidebar</span>
      </Button>
    </Tip>
  );
}
