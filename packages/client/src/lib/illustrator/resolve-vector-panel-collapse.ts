import type { VectorPreferences } from './workspace';

export interface VectorPanelCollapseState<T extends string = string> {
  activeTab: T;
  collapsed: boolean;
}

export type VectorPanelCollapseEvent<T extends string = string> =
  { type: 'tab-click'; tab: T } | { type: 'click-away' };

/**
 * User Interface preferences (§23): `autoCollapsePanels` drives the
 * sidebar panel collapse. Off (the catalogue default) reproduces the
 * stock behaviour exactly — a tab click selects that tab with the
 * panel open, and clicking away changes nothing. On, clicking the
 * active tab toggles the panel body, clicking another tab switches
 * and opens, and clicking away from the sidebar collapses the panel
 * to its tab strip. Only an explicit true enables it, so a corrupt
 * catalogue value falls back to the stock always-open sidebar.
 */
export function resolveVectorPanelCollapse<T extends string>(
  prefs: VectorPreferences,
  state: VectorPanelCollapseState<T>,
  event: VectorPanelCollapseEvent<T>,
): VectorPanelCollapseState<T> {
  if (prefs.userInterface.autoCollapsePanels !== true) {
    return event.type === 'tab-click'
      ? { activeTab: event.tab, collapsed: false }
      : { activeTab: state.activeTab, collapsed: false };
  }
  if (event.type === 'click-away') {
    return { activeTab: state.activeTab, collapsed: true };
  }
  if (event.tab === state.activeTab) {
    return { activeTab: state.activeTab, collapsed: !state.collapsed };
  }
  return { activeTab: event.tab, collapsed: false };
}
