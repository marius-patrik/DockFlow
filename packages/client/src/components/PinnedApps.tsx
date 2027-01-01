/**
 * Pinned apps surfaces (general.pinnedPlacement):
 * - sidebar: the pinned-list shell element (shell-elements.tsx)
 * - activity-bar: VS Code-style vertical icon bar on either edge,
 *   independent of the main sidebar's side, as a section of the one
 *   shell sidebar (.agents/requirements/one-shell-sidebar.md)
 * - activity-bar-top/bottom: horizontal activity bar; bottom +
 *   centred alignment + omnibar in the bar is the Windows taskbar
 *   look — general customisation, no taskbar component
 * - dock-floating: macOS-style floating dock (bottom/left/right,
 *   optional magnification)
 *
 * Every surface shares this file's button, badges, drag-reorder and
 * context actions, and marks the active app with
 * data-highlight-active so appearance.highlightStyle applies.
 */

export { PinnedActivityBar } from './PinnedApps/pinned-activity-bar';
export { PinnedAppsHost } from './PinnedApps/pinned-apps-host';
/** One function per file under ./PinnedApps/; this entry re-exports the surface. */
export { usePinnedDragReorder } from './PinnedApps/use-pinned-drag-reorder';
export { usePinnedPlacement } from './PinnedApps/use-pinned-placement';
