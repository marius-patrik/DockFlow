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
