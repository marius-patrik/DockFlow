import { ShellRegion } from '@/components/ShellLayout';
import { Sidebar, SidebarRail, useSidebar } from '@/components/ui/sidebar';
import { useKeyCommand } from '@/lib/keybindings';
import { useSetting } from '@/lib/settings';
import { isShellRegionHidden } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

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
  const pinnedPlacement = useSetting<string>('general.pinnedPlacement');
  const pinnedActivityBarSide = useSetting<string>('general.activityBarSide');
  // The sidebar container is fixed to its window edge; a vertical
  // activity bar on the SAME edge sits in flow
  // beside it, so the fixed sidebar must start after it — otherwise it
  // paints over the activity bar (the VS Code profile bug: activity bar
  // rendered but completely hidden under the sidebar).
  const pinnedSide =
    pinnedPlacement === 'activity-bar'
      ? pinnedActivityBarSide === 'right'
        ? 'right'
        : 'left'
      : null;
  const sidebarSide = sidebarPosition === 'right' ? 'right' : 'left';
  const edgeOffset = pinnedSide === sidebarSide ? 'var(--activitybar-width)' : undefined;
  // A horizontal activity bar is a full-width row above/below the shell
  // row; the fixed sidebar must start after it, not paint over it.
  const topBar =
    pinnedPlacement === 'activity-bar-top' ? 'var(--activitybar-horizontal-height, 35px)' : '0px';
  const bottomBar =
    pinnedPlacement === 'activity-bar-bottom'
      ? 'var(--activitybar-horizontal-height, 35px)'
      : '0px';
  const sidebarHidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, 'sidebar'));
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  const titlebarHidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, 'titlebar'));
  const statusbarHidden = useAppStore((state) =>
    isShellRegionHidden(state.shellLayout, 'statusbar'),
  );
  const titlebarOffset =
    titlebarPlacement === 'inset' || (titlebarHidden && !shellEditMode)
      ? '0px'
      : 'var(--titlebar-height-px, 36px)';
  const statusbarOffset =
    statusbarPlacement === 'inset' || (statusbarHidden && !shellEditMode)
      ? '0px'
      : 'var(--statusbar-height-px, 28px)';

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

  // hiddenRegions: sidebar renders nothing outside layout edit mode
  // (elements stay placed; unhide in the layout editor to restore).
  if (sidebarHidden && !shellEditMode) return null;

  return (
    <Sidebar
      collapsible="icon"
      side={sidebarPosition === 'right' ? 'right' : 'left'}
      className="inset-y-auto h-auto"
      style={{
        // Sidebar sits strictly between the full-width bars (never under
        // the titlebar); inset bars let it span the full height instead.
        top: `calc(${titlebarOffset} + ${topBar})`,
        bottom: `calc(${statusbarOffset} + ${bottomBar})`,
        height: `calc(100dvh - ${titlebarOffset} - ${topBar} - ${statusbarOffset} - ${bottomBar})`,
        ...(edgeOffset
          ? sidebarSide === 'left'
            ? { left: edgeOffset }
            : { right: edgeOffset }
          : {}),
      }}
    >
      {/* Collapsed geometry is owned by index.css (collapsed-centering
          block): rail = chrome element + 2x spacing, buttons are
          chrome-element squares centred in it. Resize cursor flips
          with the side the rail sits on. */}
      <div
        data-sidebar-column=""
        className={`relative flex min-h-0 w-full min-w-0 flex-1 flex-col px-1 py-1 group-data-[collapsible=icon]:cursor-e-resize group-data-[collapsible=icon]:px-2 [[data-side=right][data-collapsible=icon]_&]:cursor-w-resize ${
          shellEditMode
            ? 'min-w-56 outline-1 outline-dashed outline-primary/60 -outline-offset-1'
            : ''
        }`}
      >
        {shellEditMode && sidebarHidden ? (
          <span className="pointer-events-none absolute top-1 right-1 z-30 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
            Sidebar hidden — shown for editing
          </span>
        ) : null}
        <ShellRegion region="sidebar" onClick={expandOnEmptyClick} />
      </div>
      <SidebarRail />
    </Sidebar>
  );
}
