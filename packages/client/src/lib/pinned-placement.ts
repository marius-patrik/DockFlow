/**
 * Pinned-apps placement: where the pinned panel buttons live.
 *
 * One setting (`general.pinnedPlacement`) chooses the surface; layout
 * themes/profiles set it as a default (VS Code -> activity bar, macOS ->
 * floating dock, Windows -> activity bar at the bottom, which is what
 * makes the taskbar look, Dockflow -> sidebar) and the user layer
 * overrides like any other setting. There is no profile-specific
 * surface component: a taskbar is just the general horizontal activity
 * bar (bottom placement + alignment/height/colour customisation +
 * the omnibar in the activity bar). The pinned list itself
 * (`general.pinnedPanels`) and its order are shared by every surface.
 */

export type PinnedPlacement =
  | 'sidebar'
  | 'activity-bar'
  | 'activity-bar-top'
  | 'activity-bar-bottom'
  | 'hidden'
  | 'dock-floating';
export type PinnedDockPosition = 'bottom' | 'left' | 'right' | 'top';
export type PinnedDockAlign = 'start' | 'center' | 'end';
export type PinnedActivityBarSide = 'left' | 'right';

export const PINNED_PLACEMENTS: { value: PinnedPlacement; label: string }[] = [
  { value: 'sidebar', label: 'Sidebar' },
  { value: 'activity-bar', label: 'Activity bar (side)' },
  { value: 'activity-bar-top', label: 'Activity bar (top)' },
  { value: 'activity-bar-bottom', label: 'Activity bar (bottom)' },
  { value: 'hidden', label: 'Hidden' },
  { value: 'dock-floating', label: 'Floating dock' },
];

export function isPinnedPlacement(value: unknown): value is PinnedPlacement {
  return (
    value === 'sidebar' ||
    value === 'activity-bar' ||
    value === 'activity-bar-top' ||
    value === 'activity-bar-bottom' ||
    value === 'hidden' ||
    value === 'dock-floating'
  );
}

/** Stored values from before the edge dock was retired: the old
 * Windows taskbar surface is exactly the bottom activity bar. */
export function normalizePinnedPlacement(value: unknown): PinnedPlacement {
  if (value === 'dock-edge') return 'activity-bar-bottom';
  return isPinnedPlacement(value) ? value : 'sidebar';
}

export function isPinnedDockPosition(value: unknown): value is PinnedDockPosition {
  return value === 'bottom' || value === 'left' || value === 'right' || value === 'top';
}

export function isPinnedDockAlign(value: unknown): value is PinnedDockAlign {
  return value === 'start' || value === 'center' || value === 'end';
}

export function isPinnedActivityBarSide(value: unknown): value is PinnedActivityBarSide {
  return value === 'left' || value === 'right';
}
