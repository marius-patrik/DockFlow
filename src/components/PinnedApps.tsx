/**
 * Pinned apps surfaces (general.pinnedPlacement):
 * - sidebar: the pinned-list shell element (shell-elements.tsx)
 * - activity-bar: VS Code-style vertical icon bar on either edge,
 *   independent of the main sidebar's side, as a section of the one
 *   shell sidebar (docs/plans/one-shell-sidebar.md)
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

/** Split into declaration parts under ./PinnedApps/ so no single file is a god-file. */
export {
  setPinnedPanels,
  usePinnedContextActions,
  usePinnedDragReorder,
  usePinnedPlacement,
} from './PinnedApps/part-01';
export {
  PinnedActivityBar,
  PinnedActivityBarHorizontal,
  PinnedAppsHost,
  PinnedFloatingDock,
} from './PinnedApps/part-02';
