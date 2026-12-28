/**
 * Placeable chevron action (TODO row 9, Patrik 2026-12-28): decorative
 * by default — a chevron collapses the sidebar only when its action is
 * explicitly set to a toggle in the layout inspector. Unknown or
 * missing actions resolve to decorative, never to a toggle.
 */

export type ChevronAction =
  'none' | 'toggle-sidebar' | 'toggle-secondary-sidebar' | 'toggle-secondary-panel';

export function resolveChevronAction(action: unknown): ChevronAction {
  return action === 'toggle-sidebar' ||
    action === 'toggle-secondary-sidebar' ||
    action === 'toggle-secondary-panel'
    ? action
    : 'none';
}
