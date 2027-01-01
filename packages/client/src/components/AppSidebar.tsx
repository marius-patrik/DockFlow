import * as React from 'react';
import { PinnedActivityBar } from '@/components/PinnedApps';
import { ShellRegion } from '@/components/shell-region';
import { Sidebar, SidebarRail, useSidebar } from '@/components/ui/sidebar';
import { resolveEditModeRegion } from '@/lib/resolve-edit-mode-region';
import { resolveSwipeGesture } from '@/lib/responsive/resolve-swipe-gesture';
import { isShellRegionHidden } from '@/lib/shell-layout';
import { resolveShellSidebar } from '@/lib/shell-sidebar/resolve-shell-sidebar';
import { useKeyCommand } from '@/lib/use-key-command';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';

/**
 * The primary shell sidebar (.agents/requirements/one-shell-sidebar.md):
 * pinned rail section (activity-bar placement) + shell-layout content
 * column, positioned/sized via appearance.sidebar*. The secondary tab
 * sidebar is independent (own side/width) and opening it never closes
 * or swaps this sidebar.
 */
export function AppSidebar() {
  const {
    toggleSidebar,
    state: sidebarState,
    setOpen,
    isMobile,
    openMobile,
    setOpenMobile,
  } = useSidebar();
  const touchMode = useSetting<string>('appearance.touchMode');
  const titlebarPlacement = useSetting<string>('appearance.titlebarPlacement');
  const statusbarPlacement = useSetting<string>('appearance.statusbarPlacement');
  const pinnedPlacement = useSetting<string>('general.pinnedPlacement');
  const compactRail = useSetting<boolean>('workbench.activityBarCompact') === true;
  const sidebarHidden = useAppStore((state) => isShellRegionHidden(state.shellLayout, 'sidebar'));
  const shellEditMode = useAppStore((state) => state.shellEditMode);
  const secondarySidebarOpen = useAppStore((state) => state.secondarySidebarOpen);
  const hasAccountElement = useAppStore((state) =>
    (state.shellLayout.regions.sidebar ?? []).some(
      (instance) => instance.elementId === 'account-menu',
    ),
  );
  // Edit mode guarantee: the sidebar renders expanded and selectable
  // even when hidden/collapsed (badge shows the persisted state).
  const sidebarEdit = resolveEditModeRegion({
    editMode: shellEditMode,
    hidden: sidebarHidden,
    collapsed: sidebarState === 'collapsed',
    zen: false,
  });
  const sidebar = resolveShellSidebar({
    sidebarPosition: useSetting<string>('appearance.sidebarPosition'),
    sidebarWidth: useSetting<number>('appearance.sidebarWidth'),
    sidebarCollapsed: sidebarState === 'collapsed' && !sidebarEdit.expanded,
    sidebarCollapseMode: useSetting<string>('appearance.sidebarCollapseMode'),
    sidebarRegionHidden: sidebarHidden && !sidebarEdit.rendered,
    pinnedPlacement,
    activityBarSide: useSetting<string>('general.activityBarSide'),
    secondarySidebarOpen: secondarySidebarOpen && !shellEditMode,
    secondarySidebarEnabled: useSetting<boolean>('general.secondarySidebarEnabled'),
    secondarySidebarSide: useSetting<string>('general.secondarySidebarSide'),
    secondarySidebarWidth: useSetting<number>('general.secondarySidebarWidth'),
  });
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

  // Touch edge-swipe (UX §11): swipe in from the sidebar's window
  // edge opens the overlay, swipe back closes it. Classification is
  // the pure resolver (scroll-dominant movement never triggers);
  // Touch mode Off opts out with the rest of the touch surface.
  const sidebarSide = sidebar.side;
  React.useEffect(() => {
    if (!isMobile || touchMode === 'off') return;
    let start: { x: number; y: number } | null = null;
    const onTouchStart = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      start = touch ? { x: touch.clientX, y: touch.clientY } : null;
    };
    const onTouchEnd = (event: TouchEvent) => {
      const touch = event.changedTouches[0];
      if (!start || !touch) return;
      const gesture = resolveSwipeGesture({
        start,
        end: { x: touch.clientX, y: touch.clientY },
        viewportWidthPx: window.innerWidth,
        sidebarSide,
        sidebarOpen: openMobile,
      });
      start = null;
      if (gesture === 'open-sidebar') setOpenMobile(true);
      if (gesture === 'close-sidebar') setOpenMobile(false);
    };
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchend', onTouchEnd);
    };
  }, [isMobile, touchMode, sidebarSide, openMobile, setOpenMobile]);

  // Clicking empty space in the collapsed (icon) sidebar expands it.
  const expandOnEmptyClick = (event: React.MouseEvent) => {
    if (sidebarState !== 'collapsed') return;
    const target = event.target as HTMLElement;
    if (target.closest('button, a, input, [role="menuitem"], [data-slot="sidebar-rail"]')) return;
    setOpen(true);
  };

  // Collapsed in hidden mode: no sidebar, no rail, no leftover icons
  // (edit mode already forced expanded above, so it stays editable).
  if (sidebar.collapsedHidden) return null;
  // Nothing to show: content hidden and no rail section. (Secondary
  // tabs render in their own Dockview edge group, at their own side.)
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
    <PinnedActivityBar side={sidebar.side} showAccountFoot={!showContent || !hasAccountElement} />
  ) : null;
  const content = showContent ? (
    <div
      data-sidebar-column=""
      data-shell-region-chrome="sidebar"
      className={`relative flex min-h-0 min-w-0 flex-1 flex-col px-1 py-1 group-data-[collapsible=icon]:cursor-e-resize group-data-[collapsible=icon]:px-2 [[data-side=right][data-collapsible=icon]_&]:cursor-w-resize ${
        shellEditMode
          ? 'min-w-56 outline-(length:--border-width) outline-dashed outline-primary/60 -outline-offset-1'
          : ''
      }`}
    >
      {sidebarEdit.badge === 'hidden' ? (
        <span className="pointer-events-none absolute top-1 end-1 z-30 rounded bg-primary px-1.5 py-0.5 text-mini font-medium text-primary-foreground">
          Sidebar hidden — shown for editing
        </span>
      ) : null}
      <ShellRegion region="sidebar" onClick={expandOnEmptyClick} />
    </div>
  ) : null;
  // Rail order inside the one sidebar: window edge or content edge.
  const railFirst = sidebar.side === 'left' ? sidebar.railOnWindowEdge : !sidebar.railOnWindowEdge;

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
