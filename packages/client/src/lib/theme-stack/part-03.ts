import { EMPTY_CONTEXT_MENU_CONFIG } from '@/lib/context-menu-config';
import { DEFAULT_PINNED_PANELS } from '@/lib/default-pinned-panels';
import { dockflowLayout, type ThemeLayerDoc } from './part-01';

/**
 * Stock defaults for non-schema extras, applied on a profile switch
 * before the stack and the target snapshot, so a key the target
 * profile never set cannot leak in from the outgoing profile. The
 * shell layout default is the Dockflow profile's own layout: the
 * Dockflow profile is the defaults, so its diff is empty.
 */
export const PROFILE_EXTRA_DEFAULTS: Record<string, unknown> = {
  'general.pinnedPanels': [...DEFAULT_PINNED_PANELS],
  'general.shellLayout': (dockflowLayout as ThemeLayerDoc).settings['general.shellLayout'],
  // No stock tree: a profile without one derives it from its layer
  // settings; null clears the outgoing profile's tree on switch.
  'general.declarativeLayout': null,
  'general.contextMenu': EMPTY_CONTEXT_MENU_CONFIG,
  'keybindings.overrides': {},
  'keybindings.whenClauses': {},
  'appearance.themeVars': {},
  'appearance.panelIconMappings': {},
  'appearance.fileIconMappings': {},
  'appearance.customIcons': [],
};
