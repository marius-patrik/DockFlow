import {
  parseKeybindingOverrides,
  parseKeybindingWhenClauses,
  type ThemeLayerKind,
} from '@/lib/theme-stack';

/** Snapshot the resolved stack + user overrides into folder layers by kind. */
export function snapshotProfileLayers(
  resolved: Record<string, unknown>,
  current: Record<string, unknown>,
): Record<ThemeLayerKind, Record<string, unknown>> {
  const byKind: Record<ThemeLayerKind, Record<string, unknown>> = {
    layout: {},
    color: {},
    'ui-icons': {},
    'file-icons': {},
    'context-menu': {},
    keybindings: {},
    video: {},
  };
  const kindOf = (key: string): ThemeLayerKind =>
    key === 'keybindings.overrides' || key === 'keybindings.whenClauses'
      ? 'keybindings'
      : key.startsWith('video.')
        ? 'video'
        : key === 'general.contextMenu'
          ? 'context-menu'
          : key.includes('Icon') || key === 'appearance.animateIcons'
            ? key.startsWith('appearance.file')
              ? 'file-icons'
              : 'ui-icons'
            : key === 'appearance.theme' ||
                key === 'appearance.accentColor' ||
                key === 'appearance.themeVars'
              ? 'color'
              : 'layout';
  for (const key of Object.keys(resolved)) {
    if (current[key] !== undefined) byKind[kindOf(key)][key] = current[key];
  }
  // Live keybinding overrides become the profile's keybindings layer
  // even when no stack layer set them.
  byKind.keybindings['keybindings.overrides'] = parseKeybindingOverrides(
    current['keybindings.overrides'],
  );
  byKind.keybindings['keybindings.whenClauses'] = parseKeybindingWhenClauses(
    current['keybindings.whenClauses'],
  );
  return byKind;
}
