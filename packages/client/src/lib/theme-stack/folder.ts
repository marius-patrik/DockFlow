import type { ProfileFolder, ProfileManifest, ThemeLayerDoc } from './part-01';

export const folder = (
  manifest: unknown,
  layout: unknown,
  color: unknown,
  uiIcons: unknown,
  fileIcons: unknown,
  contextMenu: unknown,
  keybindings: unknown,
  video: unknown,
): ProfileFolder => ({
  manifest: manifest as ProfileManifest,
  layers: {
    layout: layout as ThemeLayerDoc,
    color: color as ThemeLayerDoc,
    'ui-icons': uiIcons as ThemeLayerDoc,
    'file-icons': fileIcons as ThemeLayerDoc,
    'context-menu': contextMenu as ThemeLayerDoc,
    keybindings: keybindings as ThemeLayerDoc,
    video: video as ThemeLayerDoc,
  },
  builtin: true,
});
