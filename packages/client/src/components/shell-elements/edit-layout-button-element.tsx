import { LayoutGrid } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@/components/ui/sidebar';
import { bindingLabel } from '@/lib/binding-label';
import { useKeybindingsVersion } from '@/lib/use-keybindings-version';
import { useAppStore } from '@/store/app-store';
import type { ShellElementProps } from './part-01';

/** Standalone entry point into shell layout edit mode, placeable anywhere. */
export function EditLayoutButtonElement({ region }: ShellElementProps) {
  const setShellEditMode = useAppStore((state) => state.setShellEditMode);
  useKeybindingsVersion();
  const shortcut = bindingLabel('view.edit-shell-layout');
  if (region === 'sidebar') {
    return (
      <SidebarMenu>
        <SidebarMenuItem>
          <SidebarMenuButton
            className="h-7"
            tooltip={`Edit shell layout${shortcut ? ` (${shortcut})` : ''}`}
            onClick={() => setShellEditMode(true)}
          >
            <LayoutGrid className="size-4" animateOnHover />
            <span>Edit shell layout</span>
          </SidebarMenuButton>
        </SidebarMenuItem>
      </SidebarMenu>
    );
  }
  return (
    <Tip content="Edit shell layout" shortcut={shortcut || undefined}>
      <Button
        variant="ghost"
        size="sm"
        className="h-7 gap-(--tab-spacing) px-(--tab-spacing) text-xs whitespace-nowrap"
        aria-label="Edit shell layout"
        onClick={() => setShellEditMode(true)}
      >
        <LayoutGrid className="size-3.5" />
        Edit layout
      </Button>
    </Tip>
  );
}
