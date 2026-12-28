export type ShellRegionId = 'titlebar' | 'statusbar' | 'sidebar';

export const SHELL_REGIONS: { id: ShellRegionId; label: string }[] = [
  { id: 'titlebar', label: 'Titlebar' },
  { id: 'statusbar', label: 'Status bar' },
  { id: 'sidebar', label: 'Sidebar' },
];

export interface ShellElementStyle {
  background?: string | undefined;
  /** Padding in px. */
  padding?: number | undefined;
  /** Border radius in px. */
  radius?: number | undefined;
  /** 0–1. */
  opacity?: number | undefined;
  /** Push to the end of the region (margin-top/left: auto). */
  marginAuto?: boolean | undefined;
  /** Margin in px. */
  margin?: number | undefined;
  /** Border width in px (solid, borderColor). */
  borderWidth?: number | undefined;
  borderColor?: string | undefined;
  /** Gap between the element's own children, px. */
  gap?: number | undefined;
  /** Font size in px. */
  fontSize?: number | undefined;
  fontWeight?: number | undefined;
}

export interface ShellElementInstance {
  instanceId: string;
  elementId: string;
  flexGrow?: number | undefined;
  flexShrink?: number | undefined;
  /** CSS flex-basis ('auto', '120px', '25%', …). */
  flexBasis?: string | undefined;
  align?: 'auto' | 'start' | 'center' | 'end' | 'stretch' | undefined;
  style?: ShellElementStyle | undefined;
  props?:
    | {
        text?: string | undefined;
        /** Chevron action: toggle-sidebar | toggle-secondary-sidebar |
         *  toggle-secondary-panel | none. */
        action?: string | undefined;
      }
    | undefined;
}

export interface ShellLayoutConfig {
  /** 8 = layout-controls migration applied (see parseShellLayout). */
  version: 8;
  regions: Record<ShellRegionId, ShellElementInstance[]>;
  /**
   * Regions whose chrome bar is not rendered at all (elements stay
   * placed and reappear when the region is unhidden). General
   * customisation option for every profile/user — e.g. the macOS
   * profile hides the status bar. Shell layout edit mode still shows
   * hidden bars so they can be edited/unhidden.
   */
  hiddenRegions?: ShellRegionId[] | undefined;
}

export function isShellRegionHidden(config: ShellLayoutConfig, region: ShellRegionId): boolean {
  return config.hiddenRegions?.includes(region) ?? false;
}

/** Config with one region shown/hidden (pure; caller persists). Elements
 * stay placed in a hidden region and reappear when it is shown again. */
export function withShellRegionVisible(
  config: ShellLayoutConfig,
  region: ShellRegionId,
  visible: boolean,
): ShellLayoutConfig {
  const hidden = config.hiddenRegions ?? [];
  const next = visible
    ? hidden.filter((entry) => entry !== region)
    : hidden.includes(region)
      ? hidden
      : [...hidden, region];
  return { ...config, hiddenRegions: next.length ? next : undefined };
}

/** Settings keys mirroring each region's visibility (Settings → Layout
 * "Show titlebar / status bar / sidebar"). One general mechanism: the
 * keys, the Customize Layout menu and shell edit mode all write the
 * same hiddenRegions state. */
export const SHELL_REGION_VISIBILITY_KEYS: Record<ShellRegionId, string> = {
  titlebar: 'appearance.titlebarVisible',
  statusbar: 'appearance.statusbarVisible',
  sidebar: 'appearance.sidebarVisible',
};

/** Apply explicit visibility choices; regions without a boolean choice
 * keep the config's current hidden state (stored layouts and profiles
 * that predate the keys keep working). */
export function withShellRegionVisibility(
  config: ShellLayoutConfig,
  visibility: Partial<Record<ShellRegionId, boolean>>,
): ShellLayoutConfig {
  let next = config;
  for (const { id } of SHELL_REGIONS) {
    const visible = visibility[id];
    if (typeof visible === 'boolean') next = withShellRegionVisible(next, id, visible);
  }
  return next;
}

/** Placed in a region that actually renders (not hidden). The panel
 * toolbar fallback keys off this for `toolbar-actions`: placed in a
 * hidden titlebar counts as not placed, so panels get their own. */
export function isShellElementVisible(config: ShellLayoutConfig, elementId: string): boolean {
  return SHELL_REGIONS.some(
    ({ id }) =>
      !isShellRegionHidden(config, id) &&
      config.regions[id].some((instance) => instance.elementId === elementId),
  );
}

export interface ShellElementDef {
  id: string;
  label: string;
  description: string;
  allowedRegions: ShellRegionId[];
  /** Separator / spacer / label can be placed many times. */
  multi?: boolean;
  /** Global settings.yaml keys this element owns; shown by Configure… */
  settingsKeys?: string[];
  defaultFlexGrow?: number;
  defaultFlexShrink?: number;
}

export const ALL: ShellRegionId[] = ['titlebar', 'statusbar', 'sidebar'];
export const BARS: ShellRegionId[] = ['titlebar', 'statusbar'];

export const SHELL_ELEMENTS: ShellElementDef[] = [
  {
    id: 'sidebar-toggle',
    label: 'Sidebar toggle',
    description: 'Collapse / expand the sidebar.',
    allowedRegions: ALL,
    settingsKeys: [
      'appearance.sidebarPosition',
      'appearance.sidebarCollapsed',
      'appearance.sidebarCollapseMode',
      'appearance.sidebarWidth',
    ],
  },
  {
    id: 'secondary-panel-toggle',
    label: 'Secondary panel toggle',
    description: 'Show / hide the secondary panel area. Icon follows its location setting.',
    allowedRegions: ALL,
    settingsKeys: [
      'general.secondaryPanelEnabled',
      'general.secondaryPanelLocation',
      'general.secondaryPanelToggleLocation',
      'workbench.panelAlignment',
    ],
  },
  {
    id: 'secondary-sidebar-toggle',
    label: 'Secondary sidebar toggle',
    description: 'Show / hide the secondary sidebar tab area. Icon follows its side setting.',
    allowedRegions: ALL,
    settingsKeys: [
      'general.secondarySidebarEnabled',
      'general.secondarySidebarSide',
      'general.secondarySidebarWidth',
      'general.secondarySidebarToggleLocation',
      'workbench.secondarySideBarDefaultVisibility',
    ],
  },
  {
    id: 'window-controls',
    label: 'Window controls',
    description: 'macOS traffic lights / Windows buttons (appearance.windowControls).',
    allowedRegions: BARS,
    settingsKeys: ['appearance.windowControls'],
  },
  {
    id: 'window-title',
    label: 'Window title',
    description:
      'Window title text (window.title template, else the active panel). Alignment and font are --window-title-* theme vars.',
    allowedRegions: ALL,
    settingsKeys: ['window.title'],
    defaultFlexGrow: 1,
    defaultFlexShrink: 1,
  },
  {
    id: 'menubar',
    label: 'Menu bar',
    description: 'File / Edit / View / panel / Window / Help menus.',
    allowedRegions: BARS,
    settingsKeys: ['window.menuBarVisibility'],
  },
  {
    id: 'host-switcher',
    label: 'Host switcher',
    description:
      'Select the SSH host every host-bound feature follows (Local is the built-in default). Manage hosts from its dialog.',
    allowedRegions: ALL,
  },
  {
    id: 'remote-server-switcher',
    label: 'Remote server switcher',
    description:
      'Pick the Dockflow server to log in to (system login or SSH key, wherever it runs). No server is built in; add/manage from its dialog or Settings.',
    allowedRegions: ALL,
  },
  {
    id: 'repo-selector',
    label: 'Repo selector',
    description:
      'Select the active repo (workspace folders, clones, all your GitHub repos, public GitHub search). Files, Git, GitHub and new terminals follow it.',
    allowedRegions: ALL,
  },
  {
    id: 'location-switcher',
    label: 'Location switcher',
    description: 'Jump to panels, files, diagrams and tables.',
    allowedRegions: BARS,
  },
  {
    id: 'omnibar',
    label: 'Omnibar',
    description: 'Command palette / search button.',
    allowedRegions: ALL,
    settingsKeys: [
      'general.omnibarLocation',
      'general.omnibarBackdropStyle',
      'general.omnibarBackdropBlur',
      'general.omnibarBackdropColor',
      'general.omnibarBackdropOpacity',
    ],
  },
  {
    id: 'command-centre',
    label: 'Command centre',
    description:
      'Centred title-bar search box showing the workspace name; click opens quick open / command palette, sparkle opens Chat.',
    allowedRegions: BARS,
    settingsKeys: ['window.commandCenter', 'chat.commandCenterEnabled'],
  },
  {
    id: 'toolbar-actions',
    label: 'Global toolbar',
    description:
      'The one toolbar for every tab: focused-target actions first, then the active panel’s tools. Lives in the titlebar by default; movable.',
    allowedRegions: ALL,
    settingsKeys: ['general.toolbarLabels', 'workbench.editorActionsLocation'],
  },
  {
    id: 'settings-button',
    label: 'Settings button',
    description: 'Opens the Settings tab.',
    allowedRegions: ALL,
    settingsKeys: ['general.settingsButtonLocation'],
  },
  {
    id: 'language-menu',
    label: 'Language menu',
    description: 'Interface language switcher.',
    allowedRegions: ALL,
    settingsKeys: ['general.language', 'general.languageMenuLocation'],
  },
  {
    id: 'account-menu',
    label: 'Account menu',
    description: 'Sign in / account dropdown.',
    allowedRegions: ALL,
  },
  {
    id: 'clipboard-button',
    label: 'Clipboard history',
    description: 'Open the clipboard history manager.',
    allowedRegions: ALL,
    settingsKeys: [
      'clipboard.historySize',
      'clipboard.capture',
      'clipboard.persist',
      'clipboard.clearOnLogout',
      'clipboard.clearOnKeychainLock',
    ],
  },
  {
    id: 'layout-controls',
    label: 'Layout controls',
    description:
      'Customize Layout menu: show/hide and position the sidebar, secondary sidebar, panel, activity bar, title bar and status bar, plus shell layout edit mode.',
    allowedRegions: ALL,
    settingsKeys: [
      'appearance.sidebarPosition',
      'general.secondaryPanelEnabled',
      'general.secondaryPanelLocation',
      'general.secondarySidebarEnabled',
      'general.secondarySidebarSide',
      'general.pinnedPlacement',
      'general.activityBarSide',
      'workbench.statusBarVisible',
      'workbench.secondarySideBarDefaultVisibility',
      'window.customTitleBarVisibility',
      'window.titleBarStyle',
      'workbench.editorShowTabs',
      'workbench.panelAlignment',
    ],
  },
  {
    id: 'edit-layout-button',
    label: 'Edit layout button',
    description: 'Opens shell layout edit mode.',
    allowedRegions: ALL,
  },
  {
    id: 'pinned-list',
    label: 'Pinned panels',
    description:
      'Pinned apps. Placement setting chooses sidebar list, activity bar, floating dock or edge dock; non-sidebar placements render at their edge and this element shows a placeholder in edit mode.',
    allowedRegions: ALL,
    settingsKeys: [
      'general.pinnedPlacement',
      'general.activityBarSide',
      'general.activityBarAlign',
      'general.activityBarStartButton',
      'general.activityBarLabels',
      'workbench.activityBarCompact',
      'general.pinnedDockPosition',
      'general.pinnedDockAlign',
      'general.pinnedDockOffset',
      'general.pinnedDockSize',
      'general.pinnedDockMagnification',
      'general.pinnedDockMagnificationScale',
      'general.pinnedDockMagnificationFalloff',
      'general.pinnedDockAutoHide',
      'general.pinnedDockAutoHideRevealDelay',
      'general.pinnedDockAutoHideHideDelay',
      'general.railOverflow',
      'general.pinnedDockShowLabels',
      'general.pinnedDockRunningIndicator',
      'general.pinnedDockShowRecents',
      'general.pinnedDockRecentsCount',
      'general.pinnedDockSeparator',
      'general.pinnedDockShowSettings',
      'general.pinnedHoverPreview',
      'general.pinnedHoverDelay',
    ],
  },
  {
    id: 'file-tree',
    label: 'Sidebar section',
    description:
      'Sidebar lower section: Files / Source Control / GitHub / Outline / Search / Music, switched from its header dropdown.',
    allowedRegions: ['sidebar'],
    settingsKeys: [
      'general.sidebarSection',
      'appearance.sidebarPosition',
      'appearance.sidebarWidth',
    ],
    defaultFlexGrow: 1,
    defaultFlexShrink: 1,
  },
  {
    id: 'git-status',
    label: 'Git status',
    description: 'Branch, ahead/behind and changed count.',
    allowedRegions: ALL,
  },
  {
    id: 'problems-status',
    label: 'Problems count',
    description: 'LSP errors and warnings across sessions; click opens the Problems panel.',
    allowedRegions: ALL,
  },
  {
    id: 'setup-status',
    label: 'Setup status',
    description: 'Setup checklist badge; click opens the checklist (setup.status).',
    allowedRegions: ALL,
  },
  {
    id: 'sync-status',
    label: 'Sync status',
    description: 'Account sync state: saved, syncing, offline or conflict.',
    allowedRegions: ALL,
  },
  {
    id: 'db-health',
    label: 'Database health',
    description: 'API / database connection state.',
    allowedRegions: ALL,
  },
  {
    id: 'panel-status',
    label: 'Panel status',
    description:
      'Status items contributed by the active panel (editor cursor, indentation, encoding, EOL, language). Right-click the status bar to toggle items.',
    allowedRegions: ALL,
  },
  {
    id: 'notifications-status',
    label: 'Notifications bell',
    description: 'Notification centre: recent toasts with unread count and do-not-disturb toggle.',
    allowedRegions: ALL,
    settingsKeys: ['general.notificationsDoNotDisturb'],
  },
  {
    id: 'music-status',
    label: 'Music now playing',
    description:
      'Now-playing track with play/pause and next; click opens Music. Hidden until something plays.',
    allowedRegions: ALL,
  },
  {
    id: 'active-panel',
    label: 'Active panel',
    description: 'Active panel name and open panel count.',
    allowedRegions: ALL,
  },
  {
    id: 'app-version',
    label: 'App version',
    description:
      'Dockflow version (from package.json). In the Dockflow title bar and VS Code status bar by default; click opens Settings.',
    allowedRegions: ALL,
    settingsKeys: ['general.appVersionFormat'],
  },
  {
    id: 'clock',
    label: 'Clock',
    description: 'Current time.',
    allowedRegions: ALL,
  },
  {
    id: 'separator',
    label: 'Separator',
    description: 'Divider line (vertical in bars, horizontal in sidebar).',
    allowedRegions: ALL,
    multi: true,
  },
  {
    id: 'spacer',
    label: 'Spacer (flex)',
    description: 'Flexible empty space that pushes neighbours apart.',
    allowedRegions: ALL,
    multi: true,
    defaultFlexGrow: 1,
    defaultFlexShrink: 1,
  },
  ...(['left', 'right', 'up', 'down'] as const).map((direction) => ({
    id: `chevron-${direction}`,
    label: `Chevron ${direction}`,
    description: `Placeable chevron pointing ${direction}; decorative by default (never collapses anything), action editable in the inspector.`,
    description: `Decorative chevron pointing ${direction}; inspector can assign an action (toggle sidebar / secondary areas).`,
    allowedRegions: ALL,
    multi: true,
  })),
  {
    id: 'label',
    label: 'Label',
    description: 'Custom text label (editable in the inspector).',
    allowedRegions: ALL,
    multi: true,
  },
];

export const SHELL_ELEMENT_MAP = new Map(SHELL_ELEMENTS.map((def) => [def.id, def]));

export let instanceCounter = 0;

export function createShellInstance(
  elementId: string,
  region?: ShellRegionId,
  overrides?: Partial<ShellElementInstance>,
): ShellElementInstance {
  const def = SHELL_ELEMENT_MAP.get(elementId);
  instanceCounter += 1;
  return {
    instanceId: `${elementId}-${Date.now().toString(36)}-${instanceCounter}`,
    elementId,
    flexGrow: elementId === 'omnibar' && region === 'titlebar' ? 1 : (def?.defaultFlexGrow ?? 0),
    flexShrink: def?.defaultFlexShrink ?? 1,
    flexBasis: 'auto',
    align: 'auto',
    ...(elementId === 'label' ? { props: { text: 'Label' } } : {}),
    ...overrides,
  };
}

export interface ShellLayoutSeed {
  omnibarLocation?: string | undefined;
  languageMenuLocation?: string | undefined;
  settingsButtonLocation?: string | undefined;
  /** 'statusbar' (default) | 'header' | 'sidebar' | 'hidden'. */
  secondaryPanelToggleLocation?: string | undefined;
  /** 'statusbar' (default) | 'header' | 'sidebar' | 'hidden'. */
  secondarySidebarToggleLocation?: string | undefined;
}

/**
 * Default shell (fresh users + layout reset, the Dockflow layout): the
 * titlebar is shown (menubar, app version + global toolbar), the
 * sidebar toggle sits at the right edge of
 * the status bar, location switcher, flex-growing omnibar and git status
 * fill the rest of it; pinned panels, file tree and the account menu
 * (pinned to the bottom) in the sidebar. Saved location settings still seed where
 * omnibar / language / settings start out, so an existing user's choices
 * win over these defaults; 'account' means the item lives inside the
 * account menu (no element), 'floating'/'hidden' omnibar likewise places
 * no element (a spacer keeps git status at the end of the status bar).
 */
export function defaultShellLayout(seed: ShellLayoutSeed = {}): ShellLayoutConfig {
  const omnibar = seed.omnibarLocation ?? 'statusbar';
  const language = seed.languageMenuLocation ?? 'account';
  const settingsButton = seed.settingsButtonLocation ?? 'account';
  const secondaryToggle = seed.secondaryPanelToggleLocation ?? 'statusbar';
  const secondarySidebarToggle = seed.secondarySidebarToggleLocation ?? 'statusbar';
  // Deterministic instance ids: applySettings regenerates this default on
  // every settings write until the user edits the layout, and the ids are
  // React keys — fresh ids would remount the whole shell per write
  // (docs/plans/async-ownership.md).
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
    version: 8,
    regions: {
      titlebar: [
        // Same floating-window chrome setup every desktop profile uses
        // (macOS/Windows place these in their layout layers): window
        // controls + window title. The controls element renders nothing
        // while appearance.windowControls is 'none', so profiles opt in
        // purely as data (Dockflow: custom, macOS: macos, Windows: windows).
        inst('window-controls', 'titlebar'),
        inst('window-title', 'titlebar'),
        inst('menubar', 'titlebar'),
        inst('window-title', 'titlebar'),
        // Global toolbar sits at the right of the titlebar by default;
        // the header omnibar (when seeded there) takes the flex space,
        // otherwise a spacer pushes the toolbar right.
        omnibar === 'header'
          ? inst('omnibar', 'titlebar', { flexGrow: 1 })
          : inst('spacer', 'titlebar', { flexGrow: 1 }),
        inst('app-version', 'titlebar'),
        inst('toolbar-actions', 'titlebar'),
        // Account at the right of the titlebar (screenshot default);
        // movable/removable like every shell element.
        inst('account-menu', 'titlebar'),
        ...(language === 'header' ? [inst('language-menu', 'titlebar')] : []),
        ...(settingsButton === 'header' ? [inst('settings-button', 'titlebar')] : []),
        ...(secondaryToggle === 'header' ? [inst('secondary-panel-toggle', 'titlebar')] : []),
        ...(secondarySidebarToggle === 'header'
          ? [inst('secondary-sidebar-toggle', 'titlebar')]
          : []),
      ],
      statusbar: [
        inst('host-switcher', 'statusbar'),
        // Decorative chevron separators (never collapse anything).
        inst('chevron-right', 'statusbar', { props: { action: 'none' } }),
        inst('repo-selector', 'statusbar'),
        inst('chevron-right', 'statusbar', { props: { action: 'none' } }),
        inst('location-switcher', 'statusbar'),
        omnibar === 'statusbar'
          ? inst('omnibar', 'statusbar', { flexGrow: 1 })
          : inst('spacer', 'statusbar', { flexGrow: 1 }),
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
        inst('layout-controls', 'statusbar'),
        // Right edge of the status bar (sidebar is on the right by default).
        inst('sidebar-toggle', 'statusbar'),
      ],
      sidebar: [
        // 'activity-bar' omnibar renders inside the pinned surface, no element.
        ...(omnibar === 'sidebar' ? [inst('omnibar', 'sidebar')] : []),
        inst('pinned-list', 'sidebar'),
        inst('file-tree', 'sidebar', { flexGrow: 1 }),
        ...(secondaryToggle === 'sidebar' ? [inst('secondary-panel-toggle', 'sidebar')] : []),
        ...(secondarySidebarToggle === 'sidebar'
          ? [inst('secondary-sidebar-toggle', 'sidebar')]
          : []),
      ],
    },
  };
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
