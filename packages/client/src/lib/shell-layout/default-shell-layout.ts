import { createShellInstance } from './create-shell-instance';
import {
  defaultShellBars,
  type ShellElementInstance,
  type ShellLayoutConfig,
  type ShellLayoutSeed,
  type ShellRegionId,
} from './shell-element-catalogue';

/** Default shell (fresh users + layout reset, the Dockflow layout). Saved location settings seed omnibar/language/settings placement; 'account' items live inside the account menu, 'floating'/'hidden' omnibar places no element. */
export function defaultShellLayout(seed: ShellLayoutSeed = {}): ShellLayoutConfig {
  const omnibar = seed.omnibarLocation ?? 'header';
  const language = seed.languageMenuLocation ?? 'account';
  const settingsButton = seed.settingsButtonLocation ?? 'account';
  const secondaryToggle = seed.secondaryPanelToggleLocation ?? 'statusbar';
  const secondarySidebarToggle = seed.secondarySidebarToggleLocation ?? 'statusbar';
  const seen = new Map<string, number>();
  const inst = (
    elementId: string,
    region: ShellRegionId,
    overrides?: Partial<ShellElementInstance>,
  ) => {
    const base = `${elementId}@${region}`;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return createShellInstance(elementId, region, {
      instanceId: count === 0 ? base : `${base}-${count}`,
      ...overrides,
    });
  };
  return {
    version: 11,
    bars: defaultShellBars(),
    regions: {
      // Dockflow layout (2026-12-29): menubar, repo selector,
      // separator, omnibar (location selector + chevron inside it),
      // then the global toolbar, version and layout controls. Every
      // element stays movable/removable; omnibarLocation seeds elsewhere.
      titlebar: [
        inst('menubar', 'titlebar'),
        inst('repo-selector', 'titlebar'),
        inst('separator', 'titlebar'),
        omnibar === 'header'
          ? inst('omnibar', 'titlebar', { flexGrow: 1 })
          : inst('spacer', 'titlebar', { flexGrow: 1 }),
        inst('app-version', 'titlebar'),
        inst('layout-controls', 'titlebar'),
        ...(language === 'header' ? [inst('language-menu', 'titlebar')] : []),
        ...(settingsButton === 'header' ? [inst('settings-button', 'titlebar')] : []),
        ...(secondaryToggle === 'header' ? [inst('secondary-panel-toggle', 'titlebar')] : []),
        ...(secondarySidebarToggle === 'header'
          ? [inst('secondary-sidebar-toggle', 'titlebar')]
          : []),
      ],
      // Second generic bar below the titlebar (#1897): the global
      // toolbar lives here in the Dockflow layout, not in the titlebar.
      toolbar: [inst('toolbar-actions', 'toolbar')],
      statusbar: [
        ...(omnibar === 'statusbar' ? [inst('omnibar', 'statusbar', { flexGrow: 1 })] : []),
        inst('git-status', 'statusbar'),
        inst('setup-status', 'statusbar'),
        inst('sync-status', 'statusbar'),
        inst('clipboard-button', 'statusbar'),
        ...(settingsButton === 'statusbar' ? [inst('settings-button', 'statusbar')] : []),
        ...(language === 'statusbar' ? [inst('language-menu', 'statusbar')] : []),
        ...(secondaryToggle === 'statusbar' ? [inst('secondary-panel-toggle', 'statusbar')] : []),
        ...(secondarySidebarToggle === 'statusbar'
          ? [inst('secondary-sidebar-toggle', 'statusbar')]
          : []),
        inst('sidebar-toggle', 'statusbar'),
      ],
      sidebar: [
        ...(omnibar === 'sidebar' ? [inst('omnibar', 'sidebar')] : []),
        inst('pinned-list', 'sidebar'),
        inst('file-tree', 'sidebar', { flexGrow: 1 }),
        ...(secondaryToggle === 'sidebar' ? [inst('secondary-panel-toggle', 'sidebar')] : []),
        ...(secondarySidebarToggle === 'sidebar'
          ? [inst('secondary-sidebar-toggle', 'sidebar')]
          : []),
        // Account pinned to the sidebar bottom; the host selector
        // lives inside its menu by default.
        inst('account-menu', 'sidebar'),
      ],
      // Activity bar instance (#1897): empty in the Dockflow layout
      // (pinned apps live in the sidebar list); drag elements here or
      // pick an activity-bar pinned placement to use it as a rail.
      activitybar: [],
    },
  };
}
