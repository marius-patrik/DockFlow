import { GRAYSCALE_SETTINGS, VIEW_MODES, ZOOM_PRESETS } from '@dockflow/plugin-slide/functions/slide-view';

export function viewCatalogue() {
  return {
    modes: [...VIEW_MODES],
    zoomPresets: [...ZOOM_PRESETS],
    grayscaleSettings: [...GRAYSCALE_SETTINGS],
    colorModes: ['color', 'grayscale', 'blackAndWhite'],
    masterViews: ['slideMaster', 'handoutMaster', 'notesMaster'],
    macrosEntry: 'view.macros (§21)',
    ribbonDisplay: ['autoHide', 'showTabs', 'showTabsAndCommands'],
    officeThemes: ['colorful', 'darkGray', 'black', 'white', 'system'],
  };
}
