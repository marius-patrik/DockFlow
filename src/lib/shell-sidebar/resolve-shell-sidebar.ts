/**
 * Primary shell sidebar: the activity rail and the shell-layout
 * sidebar region are sections of one sidebar with one position, one
 * content width and one visibility — all layer-adjustable through the
 * canonical `appearance.sidebar*` settings.
 *
 * The secondary sidebar tab area is NOT part of this slot (Patrik
 * 2026-12-28): it has its own side/width/visibility
 * (`general.secondarySidebarSide/Width`, Dockview edge group in
 * lib/layout), so primary right + secondary left both stay open.
 * Opening the secondary never swaps out or closes the primary.
 */

export type ShellSidebarSide = 'left' | 'right';
export type ShellSidebarContent = 'shell' | 'hidden';

export interface ShellSidebarInput {
  sidebarPosition?: unknown;
  sidebarWidth?: unknown;
  sidebarCollapsed?: unknown;
  /** Shell-layout layer hid the sidebar region (content column). */
  sidebarRegionHidden?: boolean | undefined;
  pinnedPlacement?: unknown;
  activityBarSide?: unknown;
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
    // Collapsed keeps the shell icon column / rail.
    expanded: content === 'shell' && input.sidebarCollapsed !== true,
  };
}
