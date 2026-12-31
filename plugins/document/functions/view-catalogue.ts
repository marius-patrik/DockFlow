import {
  BROWSE_KINDS,
  DEFAULT_VIEW_SETTINGS,
  NAV_TABS,
  STATUS_ITEMS,
  VIEW_MODES,
  ZOOM_FIT_MODES,
} from './view';

export function viewCatalogue() {
  return {
    modes: [...VIEW_MODES],
    zoomFitModes: [...ZOOM_FIT_MODES],
    navTabs: [...NAV_TABS],
    statusItems: [...STATUS_ITEMS],
    browseKinds: [...BROWSE_KINDS],
    defaults: DEFAULT_VIEW_SETTINGS,
  };
}
