import { PinnedActivityBar } from '@/components/PinnedApps';
import { ShellRegion } from '@/components/ShellLayout';
import { Sidebar, SidebarRail, useSidebar } from '@/components/ui/sidebar';
import { useKeyCommand } from '@/lib/keybindings';
import { useSetting } from '@/lib/settings';
import { isShellRegionHidden } from '@/lib/shell-layout';
import { resolveShellSidebar } from '@/lib/shell-sidebar/resolve-shell-sidebar';
import { useAppStore } from '@/store/app-store';

/**
 * The one shell sidebar (docs/plans/one-shell-sidebar.md): pinned rail
 * section (activity-bar placement) + shell-layout content column, or
 * the secondary tab area swapped into the same slot. One position,
 * width and visibility, all layer-adjustable via appearance.sidebar*.
 */
export function AppSidebar() {
  const { toggleSidebar, state: sidebarState, setOpen } = useSidebar();
  const titlebarPlacement = useSetting<string>('appearance.titlebarPlacement');
  const statusbarPlacement = useSetting<string>('appearance.statusbarPlacement');
  const pinnedPlacement = useSetting<string>('general.pinnedPlacement');
  const compactRail = useSetting<boolean>('workbench.activityBarCompact') === true;
  const sidebarHidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, 'sidebar'));
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  const secondarySidebarOpen = useAppStore((state) => state.secondarySidebarOpen);
  const hasAccountElement = useAppStore((state) =>
    state.shellLayout.regions.sidebar.some((instance) => instance.elementId === 'account-menu'),
  );
  const sidebar = resolveShellSidebar({
    sidebarPosition: useSetting<string>('appearance.sidebarPosition'),
    sidebarWidth: useSetting<number>('appearance.sidebarWidth'),
    // Provider state folds in responsive auto-collapse; edit mode
    // always shows the content column so it stays editable.
    sidebarCollapsed: !shellEditMode && sidebarState === 'collapsed',
    sidebarRegionHidden: sidebarHidden && !shellEditMode,
    pinnedPlacement,
    activityBarSide: useSetting<string>('general.activityBarSide'),
    secondarySidebarOpen: secondarySidebarOpen && !shellEditMode,
    secondarySidebarEnabled: useSetting<boolean>('general.secondarySidebarEnabled'),
    legacySecondarySide: useSetting<string>('general.secondarySidebarSide'),
    legacySecondaryWidth: useSetting<number>('general.secondarySidebarWidth'),
  });
  const titlebarHidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, 'titlebar'));
  const statusbarHidden = useAppStore((state) =>
    isShellRegionHidden(state.shellLayout, 'statusbar'),
  );
  const titlebarOffset =
    titlebarPlacement === 'inset' || titlebarHidden ? '0px' : 'var(--titlebar-height-px)';
  const statusbarOffset =
    statusbarPlacement === 'inset' || statusbarHidden ? '0px' : 'var(--statusbar-height-px)';
  // A horizontal activity bar is a full-width row above/below the shell
  // row; the fixed sidebar must start after it, not paint over it.
  const topBar =
    pinnedPlacement === 'activity-bar-top' ? 'var(--activitybar-horizontal-height, 35px)' : '0px';
  const bottomBar =
    pinnedPlacement === 'activity-bar-bottom'
      ? 'var(--activitybar-horizontal-height, 35px)'
      : '0px';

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

  // Nothing to show: content hidden/tabs-swapped and no rail section.
  // (Tabs render in the Dockview edge group at this same side/width.)
  if (!sidebar.rail && sidebar.content !== 'shell') return null;

  const railWidth = compactRail
    ? 'calc(var(--activitybar-width) * 0.75)'
    : 'var(--activitybar-width)';
  // Collapsed with a rail shows the rail alone; collapsed without one
  // shows the shell icon column.
  const showContent = sidebar.content === 'shell' && (sidebar.expanded || !sidebar.rail);
  const totalWidth = sidebar.rail
    ? showContent
      ? `calc(${sidebar.contentWidth}px + ${railWidth})`
      : railWidth
    : undefined;
  const rail = sidebar.rail ? (
    <PinnedActivityBar
      side={sidebar.side}
      showAccountFoot={!showContent || !hasAccountElement}
    />
  ) : null;
  const content = showContent ? (
    <div
      data-sidebar-column=""
      className="flex min-h-0 min-w-0 flex-1 flex-col px-1 py-1 group-data-[collapsible=icon]:cursor-e-resize group-data-[collapsible=icon]:px-2 [[data-side=right][data-collapsible=icon]_&]:cursor-w-resize"
    >
      <ShellRegion region="sidebar" onClick={expandOnEmptyClick} />
    </div>
  ) : null;
  // Rail order inside the one sidebar: window edge or content edge.
  const railFirst =
    sidebar.side === 'left' ? sidebar.railOnWindowEdge : !sidebar.railOnWindowEdge;

  return (
    <Sidebar
      collapsible="icon"
      side={sidebar.side}
      widthOverride={totalWidth}
      className="inset-y-auto h-auto"
      style={{
        // Sidebar sits strictly between the full-width bars (never under
        // the titlebar); inset bars let it span the full height instead.
        top: `calc(${titlebarOffset} + ${topBar})`,
        bottom: `calc(${statusbarOffset} + ${bottomBar})`,
        height: `calc(100dvh - ${titlebarOffset} - ${topBar} - ${statusbarOffset} - ${bottomBar})`,
      }}
    >
      <div
        data-shell-sidebar=""
        data-shell-sidebar-content={sidebar.content}
        className="flex min-h-0 w-full min-w-0 flex-1"
      >
        {railFirst ? rail : content}
        {railFirst ? content : rail}
      </div>
      <SidebarRail />
    </Sidebar>
  );
}
 * Sidebar chrome: renders the sidebar region of the shell layout config
 * (pinned list, file tree, account menu, … are elements now, movable in
 * layout edit mode).
  const sidebarPosition = useSetting<string>('appearance.sidebarPosition');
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
    titlebarPlacement === 'inset' || (titlebarHidden && !shellEditMode)
      ? '0px'
      : 'var(--titlebar-height-px, 36px)';
    statusbarPlacement === 'inset' || (statusbarHidden && !shellEditMode)
      ? '0px'
      : 'var(--statusbar-height-px, 28px)';
  // hiddenRegions: sidebar renders nothing outside layout edit mode
  // (elements stay placed; unhide in the layout editor to restore).
  if (sidebarHidden && !shellEditMode) return null;
      side={sidebarPosition === 'right' ? 'right' : 'left'}
        ...(edgeOffset
          ? sidebarSide === 'left'
            ? { left: edgeOffset }
            : { right: edgeOffset }
          : {}),
      {/* Collapsed geometry is owned by index.css (collapsed-centering
          block): rail = chrome element + 2x spacing, buttons are
          chrome-element squares centred in it. Resize cursor flips
          with the side the rail sits on. */}
        data-sidebar-column=""
        className={`relative flex min-h-0 w-full min-w-0 flex-1 flex-col px-1 py-1 group-data-[collapsible=icon]:cursor-e-resize group-data-[collapsible=icon]:px-2 [[data-side=right][data-collapsible=icon]_&]:cursor-w-resize ${
          shellEditMode
            ? 'min-w-56 outline-1 outline-dashed outline-primary/60 -outline-offset-1'
            : ''
        }`}
        {shellEditMode && sidebarHidden ? (
          <span className="pointer-events-none absolute top-1 right-1 z-30 rounded bg-primary px-1.5 py-0.5 text-[10px] font-medium text-primary-foreground">
            Sidebar hidden — shown for editing
          </span>
        ) : null}
        <ShellRegion region="sidebar" onClick={expandOnEmptyClick} />
