import { ShellRegion } from '@/components/ShellLayout';
import { Sidebar, SidebarRail, useSidebar } from '@/components/ui/sidebar';
import { useKeyCommand } from '@/lib/keybindings';
import { useSetting } from '@/lib/settings';

/**
 * Sidebar chrome: renders the sidebar region of the shell layout config
 * (pinned list, file tree, account menu, … are elements now, movable in
 * layout edit mode).
 */
export function AppSidebar() {
  const { toggleSidebar, state: sidebarState, setOpen } = useSidebar();
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');
  const titlebarPlacement = useSetting<string>('appearance.titlebarPlacement');
  const statusbarPlacement = useSetting<string>('appearance.statusbarPlacement');

  useKeyCommand({
    id: 'view.toggle-sidebar',
    label: 'Toggle sidebar',
    category: 'View',
    defaultBinding: 'mod+b',
    handler: toggleSidebar,
  });

  // Clicking empty space in the collapsed (icon) sidebar expands it.
  const expandOnEmptyClick = (event: React.MouseEvent) => {
    if (sidebarState !== 'collapsed') return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, [role="menuitem"], [data-slot="sidebar-rail"]')) return;
    setOpen(true);
  };

  return (
    <Sidebar
      collapsible="icon"
      side={sidebarPosition === 'right' ? 'right' : 'left'}
      className="inset-y-auto h-auto"
      style={{
        // Sidebar sits strictly between the full-width bars (never under
        // the titlebar); inset bars let it span the full height instead.
        top: titlebarPlacement === 'inset' ? 0 : 'var(--titlebar-height-px)',
        bottom: statusbarPlacement === 'inset' ? 0 : 'var(--statusbar-height-px)',
        height: `calc(100dvh - ${titlebarPlacement === 'inset' ? '0px' : 'var(--titlebar-height-px)'} - ${statusbarPlacement === 'inset' ? '0px' : 'var(--statusbar-height-px)'})`,
      }}
    >
      {/* Collapsed px-2 is half the centering contract: 48px rail - 8px
          per side = the 32px column the size-8 menu buttons fill exactly
          (index.css collapsed-centering block removes every other inset).
          Resize cursor flips with the side the rail sits on. */}
      <div
        data-sidebar-column=""
        className="flex min-h-0 w-full min-w-0 flex-1 flex-col px-1 py-1 group-data-[collapsible=icon]:cursor-e-resize group-data-[collapsible=icon]:px-2 [[data-side=right][data-collapsible=icon]_&]:cursor-w-resize"
      >
        <ShellRegion region="sidebar" onClick={expandOnEmptyClick} />
      </div>
      <SidebarRail />
    </Sidebar>
  );
}
