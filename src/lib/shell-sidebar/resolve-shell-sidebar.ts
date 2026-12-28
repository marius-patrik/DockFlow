/**
 * One shell sidebar (docs/plans/one-shell-sidebar.md): the activity
 * rail, the shell-layout sidebar region and the secondary tab sidebar
 * are sections/states of a single sidebar slot with one position, one
 * content width and one visibility — all layer-adjustable through the
 * canonical `appearance.sidebar*` settings. Legacy secondary-sidebar
 * side/width values are migration fallbacks only.
 */

export type ShellSidebarSide = 'left' | 'right';
export type ShellSidebarContent = 'shell' | 'tabs' | 'hidden';

export interface ShellSidebarInput {
  sidebarPosition?: unknown;
  sidebarWidth?: unknown;
  sidebarCollapsed?: unknown;
  /** 'hidden' (default: collapsed shows nothing) | 'icons'. */
  sidebarCollapseMode?: unknown;
  /** Shell-layout layer hid the sidebar region (content column). */
  sidebarRegionHidden?: boolean | undefined;
  pinnedPlacement?: unknown;
  activityBarSide?: unknown;
  secondarySidebarOpen?: boolean | undefined;
  secondarySidebarEnabled?: unknown;
  legacySecondarySide?: unknown;
  legacySecondaryWidth?: unknown;
}

export interface ShellSidebar {
  side: ShellSidebarSide;
  /** Content-column width in px (shell region or tab area). */
  contentWidth: number;
  /** Pinned apps render as the sidebar's rail section. */
  rail: boolean;
  /** Rail sits on the window edge (true) or the content edge (false). */
  railOnWindowEdge: boolean;
  /** Which content the one sidebar shows right now. */
  content: ShellSidebarContent;
  /** Expanded content column is visible (shell or tabs). */
  expanded: boolean;
  /** Collapsed in hidden mode: render nothing, no leftover icons. */
  collapsedHidden: boolean;
}

const side = (value: unknown): ShellSidebarSide | null =>
  value === 'left' || value === 'right' ? value : null;

const width = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(960, Math.max(120, Math.round(value)))
    : null;

export function resolveShellSidebar(input: ShellSidebarInput): ShellSidebar {
  const resolvedSide = side(input.sidebarPosition) ?? side(input.legacySecondarySide) ?? 'right';
  const contentWidth = width(input.sidebarWidth) ?? width(input.legacySecondaryWidth) ?? 256;
  const rail = input.pinnedPlacement === 'activity-bar';
  const activitySide = side(input.activityBarSide);
  const tabsOpen = input.secondarySidebarOpen === true && input.secondarySidebarEnabled !== false;
  const content: ShellSidebarContent = tabsOpen
    ? 'tabs'
    : input.sidebarRegionHidden
      ? 'hidden'
      : 'shell';
  return {
    side: resolvedSide,
    contentWidth,
    rail,
    railOnWindowEdge: activitySide === null || activitySide === resolvedSide,
    content,
    // Tabs expand. Collapsed shell content shows the icon column only
    // in 'icons' collapse mode; 'hidden' (default) shows nothing.
    expanded: content === 'tabs' || (content === 'shell' && input.sidebarCollapsed !== true),
    collapsedHidden:
      content === 'shell' &&
      input.sidebarCollapsed === true &&
      input.sidebarCollapseMode !== 'icons',
  };
}
