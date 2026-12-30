/**
 * Tab sizing + wrap (VS Code parity slice 8 remainder), as general
 * customisation: `editor.tabSizing` fit | shrink | fixed and
 * `editor.wrapTabs` are theme-managed settings stamped on <html> as
 * data-tab-sizing / data-wrap-tabs; index.css owns the geometry.
 * fit = tabs size to their label (stock), shrink = tabs share the
 * strip width equally and truncate, fixed = every tab is
 * --tab-fixed-width wide. Wrap lets the strip flow onto extra rows
 * instead of scrolling.
 */
export type TabSizing = 'fit' | 'shrink' | 'fixed';

export function resolveTabSizing(value: unknown): TabSizing {
  return value === 'shrink' || value === 'fixed' ? value : 'fit';
}

/** Tab height density (`editor.tabHeight`, VS Code
 * workbench.editor.tabHeight): default follows the chrome element
 * height, compact/spacious shift the tab pill (and bar, keeping the
 * uniform spacing margins) by one step. Stamped as data-tab-height;
 * index.css owns the geometry. */
export type TabHeight = 'default' | 'compact' | 'spacious';

export function resolveTabHeight(value: unknown): TabHeight {
  return value === 'compact' || value === 'spacious' ? value : 'default';
}

/** Middle-click closes a tab (VS Code behaviour); pinned tabs are
 * spared, matching Close others / Close to the right. */
export function shouldCloseOnMiddleClick(button: number, pinned: boolean): boolean {
  return button === 1 && !pinned;
}
