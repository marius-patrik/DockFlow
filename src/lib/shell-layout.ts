/**
 * Shell layout edit mode: every piece of chrome (titlebar, status bar,
 * sidebar) is a registered element instance placed in a region. The config
 * below is persisted in the settings record (`general.shellLayout`,
 * localStorage + account sync). Until the user edits the layout there is no
 * stored config: the default is seeded from the older location settings
 * (omnibar / language menu / settings button), so those keep working.
 * Once a config exists it wins over the location settings.
 */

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

const ALL: ShellRegionId[] = ['titlebar', 'statusbar', 'sidebar'];
const BARS: ShellRegionId[] = ['titlebar', 'statusbar'];

export const SHELL_ELEMENTS: ShellElementDef[] = [
  {
    id: 'sidebar-toggle',
    label: 'Sidebar toggle',
    description: 'Collapse / expand the sidebar.',
    allowedRegions: ALL,
    settingsKeys: [
      'appearance.sidebarPosition',
      'appearance.sidebarCollapsed',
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
    description: `Placeable chevron pointing ${direction}; action editable in the inspector (toggle sidebar / secondary areas, or decorative).`,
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

let instanceCounter = 0;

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
 * titlebar region is hidden (menubar, app version + global toolbar stay
 * placed there; the Dockflow profile layout shows the title bar),
 * unhiding restores them; panels render their own toolbars meanwhile —
 * general.panelToolbar), the sidebar toggle sits at the right edge of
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
    // A seeded header location (omnibar/language/settings/toggles in
    // the titlebar) is an explicit choice: keep the bar for it.
    ...([omnibar, language, settingsButton, secondaryToggle, secondarySidebarToggle].includes(
      'header',
    )
      ? {}
      : { hiddenRegions: ['titlebar'] as ShellRegionId[] }),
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
        inst('app-version', 'titlebar'),
        inst('window-title', 'titlebar'),
        // Global toolbar sits at the right of the titlebar by default;
        // the header omnibar (when seeded there) takes the flex space,
        // otherwise a spacer pushes the toolbar right.
        omnibar === 'header'
          ? inst('omnibar', 'titlebar', { flexGrow: 1 })
          : inst('spacer', 'titlebar', { flexGrow: 1 }),
        inst('toolbar-actions', 'titlebar'),
        ...(language === 'header' ? [inst('language-menu', 'titlebar')] : []),
        ...(settingsButton === 'header' ? [inst('settings-button', 'titlebar')] : []),
        ...(secondaryToggle === 'header' ? [inst('secondary-panel-toggle', 'titlebar')] : []),
        ...(secondarySidebarToggle === 'header'
          ? [inst('secondary-sidebar-toggle', 'titlebar')]
          : []),
      ],
      statusbar: [
        inst('remote-server-switcher', 'statusbar'),
        inst('host-switcher', 'statusbar'),
        inst('repo-selector', 'statusbar'),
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
        inst('account-menu', 'sidebar', { style: { marginAuto: true } }),
      ],
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseInstance(
  raw: unknown,
  region: ShellRegionId,
  index: number,
): ShellElementInstance | null {
  if (!isRecord(raw)) return null;
  const elementId = typeof raw.elementId === 'string' ? raw.elementId : '';
  const def = SHELL_ELEMENT_MAP.get(elementId);
  if (!def?.allowedRegions.includes(region)) return null;
  // Missing ids derive deterministically (element + region + position):
  // parseShellLayout runs on every settings write and ids are React keys.
  const instanceId =
    typeof raw.instanceId === 'string' && raw.instanceId
      ? raw.instanceId
      : `${elementId}@${region}-${index}`;
  const num = (value: unknown, fallback: number) =>
    typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  const style = isRecord(raw.style) ? raw.style : {};
  const props = isRecord(raw.props) ? raw.props : {};
  return {
    instanceId,
    elementId,
    flexGrow: num(raw.flexGrow, def.defaultFlexGrow ?? 0),
    flexShrink: num(raw.flexShrink, def.defaultFlexShrink ?? 1),
    flexBasis: typeof raw.flexBasis === 'string' && raw.flexBasis ? raw.flexBasis : 'auto',
    align:
      raw.align === 'start' ||
      raw.align === 'center' ||
      raw.align === 'end' ||
      raw.align === 'stretch'
        ? raw.align
        : 'auto',
    style: {
      ...(typeof style.background === 'string' && style.background
        ? { background: style.background }
        : {}),
      ...(typeof style.padding === 'number' ? { padding: style.padding } : {}),
      ...(typeof style.radius === 'number' ? { radius: style.radius } : {}),
      ...(typeof style.opacity === 'number' ? { opacity: style.opacity } : {}),
      ...(style.marginAuto === true ? { marginAuto: true } : {}),
      ...(typeof style.margin === 'number' ? { margin: style.margin } : {}),
      ...(typeof style.borderWidth === 'number' ? { borderWidth: style.borderWidth } : {}),
      ...(typeof style.borderColor === 'string' && style.borderColor
        ? { borderColor: style.borderColor }
        : {}),
      ...(typeof style.gap === 'number' ? { gap: style.gap } : {}),
      ...(typeof style.fontSize === 'number' ? { fontSize: style.fontSize } : {}),
      ...(typeof style.fontWeight === 'number' ? { fontWeight: style.fontWeight } : {}),
    },
    ...(typeof props.text === 'string' || typeof props.action === 'string'
      ? {
          props: {
            ...(typeof props.text === 'string' ? { text: props.text } : {}),
            ...(typeof props.action === 'string' ? { action: props.action } : {}),
          },
        }
      : {}),
  };
}

/** Validate a stored config; unknown/disallowed/duplicate singletons drop. */
export function parseShellLayout(raw: unknown): ShellLayoutConfig | null {
  if (!isRecord(raw) || !isRecord(raw.regions)) return null;
  const seenSingletons = new Set<string>();
  const seenInstances = new Set<string>();
  const regions = {} as Record<ShellRegionId, ShellElementInstance[]>;
  for (const { id: region } of SHELL_REGIONS) {
    const list = Array.isArray(raw.regions[region]) ? raw.regions[region] : [];
    regions[region] = [];
    for (const [index, entry] of list.entries()) {
      const instance = parseInstance(entry, region, index);
      if (!instance || seenInstances.has(instance.instanceId)) continue;
      const def = SHELL_ELEMENT_MAP.get(instance.elementId);
      if (def && !def.multi) {
        if (seenSingletons.has(instance.elementId)) continue;
        seenSingletons.add(instance.elementId);
      }
      seenInstances.add(instance.instanceId);
      regions[region].push(instance);
    }
  }
  // Migration: layouts saved before the clipboard element existed may
  // also lack the secondary-panel toggle (invisible button bug). If
  // neither is placed anywhere, append both to the status bar. Removing
  // just one later sticks; only removing both re-adds them.
  const hiddenRegions = SHELL_REGIONS.map(({ id }) => id).filter(
    (id) => Array.isArray(raw.hiddenRegions) && raw.hiddenRegions.includes(id),
  );
  const statusbarHidden = hiddenRegions.includes('statusbar');
  const placed = new Set(
    SHELL_REGIONS.flatMap(({ id }) => regions[id].map((instance) => instance.elementId)),
  );
  if (
    !statusbarHidden &&
    !placed.has('clipboard-button') &&
    !placed.has('secondary-panel-toggle')
  ) {
    regions.statusbar.push(
      createShellInstance('clipboard-button', 'statusbar', {
        instanceId: 'clipboard-button@statusbar',
      }),
    );
    regions.statusbar.push(
      createShellInstance('secondary-panel-toggle', 'statusbar', {
        instanceId: 'secondary-panel-toggle@statusbar',
      }),
    );
  }
  // Migration (v1 -> v2): layouts saved before the secondary sidebar
  // existed lack its toggle (invisible button). Append it to the status
  // bar once; the version bump is persisted on the next shell-layout
  // save, so removing the button afterwards sticks.
  if (
    !statusbarHidden &&
    !(typeof raw.version === 'number' && raw.version >= 2) &&
    !placed.has('secondary-sidebar-toggle')
  ) {
    regions.statusbar.push(
      createShellInstance('secondary-sidebar-toggle', 'statusbar', {
        instanceId: 'secondary-sidebar-toggle@statusbar',
      }),
    );
  }
  // Migration (v2 -> v3): the global toolbar is the one toolbar for
  // every tab and lives in the titlebar by default. Layouts saved
  // before it was placed by default get it appended to the titlebar
  // once; removing/moving it afterwards sticks.
  if (!(typeof raw.version === 'number' && raw.version >= 3) && !placed.has('toolbar-actions')) {
    regions.titlebar.push(
      createShellInstance('toolbar-actions', 'titlebar', {
        instanceId: 'toolbar-actions@titlebar',
      }),
    );
  }
  // Migration (v3 -> v4): the repo selector lives first in the status
  // bar by default. Layouts saved before it existed (incl. profile
  // layouts) get it prepended once; removing/moving it afterwards
  // sticks.
  if (
    !statusbarHidden &&
    !(typeof raw.version === 'number' && raw.version >= 4) &&
    !placed.has('repo-selector')
  ) {
    regions.statusbar.unshift(
      createShellInstance('repo-selector', 'statusbar', {
        instanceId: 'repo-selector@statusbar',
      }),
    );
  }
  // Migrations (v4 -> v5 setup-status, v5 -> v6 sync-status): both
  // badge state in the status bar by default. Append each once when
  // the saved layout predates it; removing/moving afterwards sticks.
  const appendOnce = (elementId: string, sinceVersion: number) => {
    if (statusbarHidden) return;
    if (typeof raw.version === 'number' && raw.version >= sinceVersion) return;
    if (placed.has(elementId)) return;
    regions.statusbar.push(
      createShellInstance(elementId, 'statusbar', { instanceId: `${elementId}@statusbar` }),
    );
  };
  appendOnce('setup-status', 5);
  appendOnce('sync-status', 6);
  // Migration (v6 -> v7): host switcher first in the status bar.
  if (
    !statusbarHidden &&
    !(typeof raw.version === 'number' && raw.version >= 7) &&
    !placed.has('host-switcher')
  ) {
    regions.statusbar.unshift(
      createShellInstance('host-switcher', 'statusbar', {
        instanceId: 'host-switcher@statusbar',
      }),
    );
  }
  // Migration (v7 -> v8): layout controls (Customize Layout menu) in
  // the status bar by default; removing/moving it afterwards sticks.
  appendOnce('layout-controls', 8);
  return { version: 8, regions, ...(hiddenRegions.length ? { hiddenRegions } : {}) };
}

export function isShellElementPlaced(config: ShellLayoutConfig, elementId: string): boolean {
  return SHELL_REGIONS.some(({ id }) =>
    config.regions[id].some((instance) => instance.elementId === elementId),
  );
}

export function findShellInstance(
  config: ShellLayoutConfig,
  instanceId: string,
): { region: ShellRegionId; index: number; instance: ShellElementInstance } | null {
  for (const { id: region } of SHELL_REGIONS) {
    const index = config.regions[region].findIndex((entry) => entry.instanceId === instanceId);
    if (index >= 0) return { region, index, instance: config.regions[region][index] };
  }
  return null;
}

/** Config with one element instance removed (pure; caller persists). */
export function removeShellInstance(
  config: ShellLayoutConfig,
  instanceId: string,
): ShellLayoutConfig {
  const regions = { ...config.regions };
  for (const { id } of SHELL_REGIONS) {
    regions[id] = regions[id].filter((entry) => entry.instanceId !== instanceId);
  }
  return { ...config, regions };
}

/** First placed instance of an element, wherever it lives. */
export function findShellElementInstance(
  config: ShellLayoutConfig,
  elementId: string,
): { region: ShellRegionId; index: number; instance: ShellElementInstance } | null {
  for (const { id: region } of SHELL_REGIONS) {
    const index = config.regions[region].findIndex((entry) => entry.elementId === elementId);
    if (index >= 0) return { region, index, instance: config.regions[region][index] };
  }
  return null;
}
/** Global settings.json keys this element owns; shown by Configure… */

/**
 * Config with one singleton element moved to `region` (appended there,
 * instance style/props preserved, region unhidden so the move is
 * visible), or removed everywhere when `region` is null. Pure; caller
 * persists. Backs the location settings (general.omnibarLocation,
 * general.settingsButtonLocation, general.languageMenuLocation,
 * general.secondaryPanelToggleLocation,
 * general.secondarySidebarToggleLocation) so they keep applying
 * after the shell layout has been customised, instead of only
 * seeding the default layout.
 */
export function withShellElementLocation(
  config: ShellLayoutConfig,
  elementId: string,
  region: ShellRegionId | null,
): ShellLayoutConfig {
  const existing = findShellElementInstance(config, elementId)?.instance;
  if (region === null) {
    return existing ? removeShellInstance(config, existing.instanceId) : config;
  }
  if (existing && config.regions[region].some((entry) => entry.elementId === elementId)) {
    return withShellRegionVisible(config, region, true);
  }
  const without = existing ? removeShellInstance(config, existing.instanceId) : config;
  const instance =
    existing ?? createShellInstance(elementId, region, { instanceId: `${elementId}@${region}` });
  const moved: ShellLayoutConfig = {
    ...without,
    regions: { ...without.regions, [region]: [...without.regions[region], instance] },
  };
  return withShellRegionVisible(moved, region, true);
}
/** Location setting value -> shell region (null = not placed in chrome). */
export function shellRegionForLocation(value: unknown): ShellRegionId | null {
  if (value === 'header' || value === 'titlebar') return 'titlebar';
  if (value === 'statusbar' || value === 'sidebar') return value;
  return null;
}
