/**
 * Shell sidebars (.agents/requirements/one-shell-sidebar.md): one
 * primary shell sidebar — the activity rail is a section of it, not a
 * separate surface — plus the secondary tab sidebar, which is
 * independent: its own side (`general.secondarySidebarSide`) and width
 * (`general.secondarySidebarWidth`). Opening the secondary sidebar
 * never closes, moves or swaps the primary; with the primary on the
 * right and the secondary on the left, both show at once.
 */

export type ShellSidebarSide = 'left' | 'right';
export type ShellSidebarContent = 'shell' | 'hidden';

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
  secondarySidebarSide?: unknown;
  secondarySidebarWidth?: unknown;
}

export interface ShellSidebar {
  side: ShellSidebarSide;
  /** Primary content-column width in px. */
  contentWidth: number;
  /** Pinned apps render as the primary sidebar's rail section. */
  rail: boolean;
  /** Rail sits on the window edge (true) or the content edge (false). */
  railOnWindowEdge: boolean;
  /** Which content the primary sidebar shows right now. */
  content: ShellSidebarContent;
  /** Expanded primary content column is visible. */
  expanded: boolean;
  /** Collapsed in hidden mode: render nothing, no leftover icons. */
  collapsedHidden: boolean;
  /** Secondary tab sidebar side, independent of the primary. */
  secondarySide: ShellSidebarSide;
  /** Secondary tab sidebar width in px. */
  secondaryContentWidth: number;
  /** Secondary tab sidebar is open (and enabled). */
  secondaryOpen: boolean;
}

const side = (value: unknown): ShellSidebarSide | null =>
  value === 'left' || value === 'right' ? value : null;

const width = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.min(960, Math.max(120, Math.round(value)))
    : null;

export function resolveShellSidebar(input: ShellSidebarInput): ShellSidebar {
  const resolvedSide = side(input.sidebarPosition) ?? 'right';
  const contentWidth = width(input.sidebarWidth) ?? 256;
  const rail = input.pinnedPlacement === 'activity-bar';
  const activitySide = side(input.activityBarSide);
  const content: ShellSidebarContent = input.sidebarRegionHidden ? 'hidden' : 'shell';
  return {
    side: resolvedSide,
    contentWidth,
    rail,
    railOnWindowEdge: activitySide === null || activitySide === resolvedSide,
    content,
    // Collapsed shell content shows the icon column only in 'icons'
    // collapse mode; 'hidden' (default) shows nothing.
    expanded: content === 'shell' && input.sidebarCollapsed !== true,
    collapsedHidden:
      content === 'shell' &&
      input.sidebarCollapsed === true &&
      input.sidebarCollapseMode !== 'icons',
    secondarySide: side(input.secondarySidebarSide) ?? 'left',
    secondaryContentWidth: width(input.secondarySidebarWidth) ?? 280,
    secondaryOpen: input.secondarySidebarOpen === true && input.secondarySidebarEnabled !== false,
  };
}
