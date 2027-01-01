export type BuiltinShellRegionId = 'titlebar' | 'toolbar' | 'statusbar' | 'sidebar' | 'activitybar';
/** A bar instance id: a builtin id, or a user-added `bar-<n>` id. */
export type ShellRegionId = string;

/** Where a bar instance sits. `side` (builtin sidebar/activity bar)
 * follows the profile side settings; user bars pick left/right. */
export type ShellBarPlacement = 'top' | 'bottom' | 'left' | 'right' | 'side';

/**
 * One canonical generic bar container definition (#1897). Every shell
 * bar — titlebar, the second toolbar bar below it, status bar, the
 * sidebar column and the activity bar — is an instance of this one
 * definition: placement + order + visibility key are data here, and
 * the region list, element allowed-regions, visibility-key map and
 * chrome rendering all derive from it. Users add further instances
 * of the same container (config.bars, addShellBar) at any placement,
 * any number of times; items are per-instance shell element instances
 * persisted in the layout config.
 */
export interface ShellBarDef {
  id: BuiltinShellRegionId;
  label: string;
  placement: ShellBarPlacement;
  /** Stack order within the placement (top bars: titlebar, then toolbar). */
  order: number;
  visibilityKey?: string | undefined;
}

export const SHELL_BARS: ShellBarDef[] = [
  {
    id: 'titlebar',
    label: 'Titlebar',
    placement: 'top',
    order: 0,
    visibilityKey: 'appearance.titlebarVisible',
  },
  {
    id: 'toolbar',
    label: 'Toolbar bar',
    placement: 'top',
    order: 1,
    visibilityKey: 'appearance.toolbarVisible',
  },
  {
    id: 'statusbar',
    label: 'Status bar',
    placement: 'bottom',
    order: 0,
    visibilityKey: 'appearance.statusbarVisible',
  },
  {
    id: 'sidebar',
    label: 'Sidebar',
    placement: 'side',
    order: 0,
    visibilityKey: 'appearance.sidebarVisible',
  },
  {
    id: 'activitybar',
    label: 'Activity bar',
    placement: 'side',
    order: 1,
  },
];

export const SHELL_REGIONS: { id: BuiltinShellRegionId; label: string }[] = SHELL_BARS.map(
  ({ id, label }) => ({ id, label }),
);

/** One bar instance in a layout config (builtin or user-added). */
export interface ShellBarInstance {
  id: string;
  label: string;
  placement: ShellBarPlacement;
  order: number;
}

export function defaultShellBars(): ShellBarInstance[] {
  return SHELL_BARS.map(({ id, label, placement, order }) => ({ id, label, placement, order }));
}

export function isBuiltinShellBar(id: string): id is BuiltinShellRegionId {
  return SHELL_BARS.some((bar) => bar.id === id);
}

export function shellBarOrientation(placement: ShellBarPlacement): 'horizontal' | 'vertical' {
  return placement === 'top' || placement === 'bottom' ? 'horizontal' : 'vertical';
}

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
  /** 11 = bar instances: activity bar + user-added bars (see parseShellLayout). */
  version: 11;
  /** Every bar instance (builtin + user-added); absent = builtin set. */
  bars?: ShellBarInstance[] | undefined;
  regions: Record<BuiltinShellRegionId, ShellElementInstance[]> &
    Record<string, ShellElementInstance[] | undefined>;
  /**
   * Regions whose chrome bar is not rendered at all (elements stay
   * placed and reappear when the region is unhidden). General
   * customisation option for every profile/user — e.g. the macOS
   * profile hides the status bar. Shell layout edit mode still shows
   * hidden bars so they can be edited/unhidden.
   */
  hiddenRegions?: string[] | undefined;
}

/** Settings keys mirroring each region's visibility (Settings → Layout
 * "Show titlebar / status bar / sidebar"). One general mechanism: the
 * keys, the Customize Layout menu and shell edit mode all write the
 * same hiddenRegions state. */
export const SHELL_REGION_VISIBILITY_KEYS: Partial<Record<BuiltinShellRegionId, string>> =
  Object.fromEntries(
    SHELL_BARS.flatMap((bar) => (bar.visibilityKey ? [[bar.id, bar.visibilityKey]] : [])),
  );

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
  /**
   * Width-pressure contract, declared once here and derived everywhere
   * (instance creation, stored-layout parsing, bar rendering, the
   * layout inspector): only an element whose content is designed to
   * give up width — truncating text, an overflow partition, empty
   * space, an internally scrolling section — declares a shrink factor.
   * Every other element is fixed-content: it keeps its intrinsic
   * width in a bar and never truncates or paints over a neighbour
   * (#1854); the flexible elements absorb the shortfall.
   */
  defaultFlexShrink?: number;
}

export const ALL: ShellRegionId[] = SHELL_BARS.map((bar) => bar.id);

export const BARS: ShellRegionId[] = SHELL_BARS.filter(
  (bar) => shellBarOrientation(bar.placement) === 'horizontal',
).map((bar) => bar.id);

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
      'workbench.panel.alignment',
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
    defaultFlexShrink: 0,
  },
  {
    id: 'host-switcher',
    label: 'Host switcher',
    description:
      'Select the SSH host every host-bound feature follows (Local is the built-in default). Lives in the account menu by default; place this element to show it in a bar instead.',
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
    description:
      'Jump to panels, files, diagrams and tables. Part of the omnibar by default; place this element to show it separately.',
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
      'general.omnibarLocationSelector',
      'general.appSearchInputs',
    ],
    // Flexible absorber: the search text truncates inside the bar.
    defaultFlexShrink: 1,
  },
  {
    id: 'command-centre',
    label: 'Command centre',
    description:
      'Centred title-bar search box showing the workspace name; click opens quick open / command palette, sparkle opens Agent.',
    allowedRegions: BARS,
    settingsKeys: ['window.commandCenter', 'chat.commandCenterEnabled'],
    // Flexible absorber: breadcrumb crumbs truncate inside the box.
    defaultFlexShrink: 1,
  },
  {
    id: 'toolbar-actions',
    label: 'Global toolbar',
    description:
      'The one toolbar for every tab: focused-target actions first, then the active panel’s tools. Lives in the titlebar by default; movable.',
    allowedRegions: ALL,
    settingsKeys: [
      'general.toolbarLabels',
      'general.panelToolbar',
      'workbench.editor.editorActionsLocation',
    ],
    // Flexible absorber: actions partition into the More overflow.
    defaultFlexShrink: 1,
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
    label: 'Clipboard',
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
      'appearance.statusbarVisible',
      'workbench.secondarySideBarDefaultVisibility',
      'window.customTitleBarVisibility',
      'window.titleBarStyle',
      'workbench.editor.showTabs',
      'workbench.panel.alignment',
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
    allowedRegions: ['sidebar', 'activitybar'],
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
    // Version readout never truncates/shrinks in a crowded bar (#1853).
    defaultFlexShrink: 0,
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
    description: `Placeable chevron pointing ${direction}; decorative by default (never collapses anything), inspector can assign an action (toggle sidebar / secondary areas).`,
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

/** All bar instances of a config (builtin set when none persisted). */
export function resolveShellBars(config: ShellLayoutConfig): ShellBarInstance[] {
  return config.bars?.length ? config.bars : defaultShellBars();
}

/** Bars at one placement, in stack order. */
export function shellBarsAt(
  config: ShellLayoutConfig,
  placement: ShellBarPlacement,
): ShellBarInstance[] {
  return resolveShellBars(config)
    .filter((bar) => bar.placement === placement)
    .sort((a, b) => a.order - b.order);
}

/** Whether an element may live in a bar: builtin bars use the
 * element's allowedRegions; a user bar accepts by orientation
 * (horizontal-only elements stay out of vertical bars and vice versa). */
export function isElementAllowedInBar(elementId: string, bar: ShellBarInstance): boolean {
  const def = SHELL_ELEMENT_MAP.get(elementId);
  if (!def) return false;
  if (isBuiltinShellBar(bar.id)) return def.allowedRegions.includes(bar.id);
  const orientation = shellBarOrientation(bar.placement);
  return orientation === 'horizontal'
    ? def.allowedRegions.some((id) => id === 'titlebar' || id === 'toolbar' || id === 'statusbar')
    : def.allowedRegions.some((id) => id === 'sidebar' || id === 'activitybar');
}

const SHELL_BAR_PLACEMENTS: ShellBarPlacement[] = ['top', 'bottom', 'left', 'right', 'side'];

/** Validate persisted bar instances; junk drops, builtin bars are
 * always present (appended with their canonical placement/order). */
export function parseShellBars(raw: unknown): ShellBarInstance[] {
  const bars: ShellBarInstance[] = [];
  const seen = new Set<string>();
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (typeof entry !== 'object' || entry === null) continue;
      const record = entry as Record<string, unknown>;
      const id = typeof record.id === 'string' ? record.id : '';
      if (!/^[\w-]+$/.test(id) || seen.has(id)) continue;
      const placement = SHELL_BAR_PLACEMENTS.includes(record.placement as ShellBarPlacement)
        ? (record.placement as ShellBarPlacement)
        : null;
      if (!placement) continue;
      // Builtin bars keep their canonical placement (activity bar may move).
      const builtin = SHELL_BARS.find((bar) => bar.id === id);
      seen.add(id);
      bars.push({
        id,
        label:
          typeof record.label === 'string' && record.label ? record.label : (builtin?.label ?? id),
        placement: builtin && id !== 'activitybar' ? builtin.placement : placement,
        order:
          typeof record.order === 'number' && Number.isFinite(record.order)
            ? record.order
            : (builtin?.order ?? bars.length),
      });
    }
  }
  for (const bar of defaultShellBars()) if (!seen.has(bar.id)) bars.push(bar);
  return bars;
}

/** Config with one more user bar instance at `placement` (pure). */
export function addShellBar(
  config: ShellLayoutConfig,
  placement: ShellBarPlacement,
): ShellLayoutConfig {
  const bars = resolveShellBars(config);
  const used = new Set(bars.map((bar) => bar.id));
  let n = 1;
  while (used.has(`bar-${n}`)) n += 1;
  const order =
    bars
      .filter((bar) => bar.placement === placement)
      .reduce((max, bar) => Math.max(max, bar.order), -1) + 1;
  const bar: ShellBarInstance = { id: `bar-${n}`, label: `Bar ${n}`, placement, order };
  return {
    ...config,
    bars: [...bars, bar],
    regions: { ...config.regions, [bar.id]: config.regions[bar.id] ?? [] },
  };
}

/** Config without a user bar instance and its items (pure). Builtin
 * bars are hidden via hiddenRegions, never removed. */
export function removeShellBar(config: ShellLayoutConfig, id: string): ShellLayoutConfig {
  if (isBuiltinShellBar(id)) return config;
  const regions = { ...config.regions };
  delete regions[id];
  return {
    ...config,
    bars: resolveShellBars(config).filter((bar) => bar.id !== id),
    regions,
    hiddenRegions: config.hiddenRegions?.filter((entry) => entry !== id),
  };
}

/** Move a user bar (or the activity bar) to another placement (pure).
 * Items the new orientation cannot host leave with the move, so the
 * live config is exactly what parseShellLayout would keep on reload
 * (no silent loss later). */
export function withShellBarPlacement(
  config: ShellLayoutConfig,
  id: string,
  placement: ShellBarPlacement,
): ShellLayoutConfig {
  if (isBuiltinShellBar(id) && id !== 'activitybar') return config;
  const bars = resolveShellBars(config);
  const current = bars.find((bar) => bar.id === id);
  if (!current) return config;
  const order =
    bars
      .filter((bar) => bar.placement === placement && bar.id !== id)
      .reduce((max, bar) => Math.max(max, bar.order), -1) + 1;
  const moved: ShellBarInstance = { ...current, placement, order };
  return {
    ...config,
    bars: bars.map((bar) => (bar.id === id ? moved : bar)),
    regions: {
      ...config.regions,
      [id]: (config.regions[id] ?? []).filter((instance) =>
        isElementAllowedInBar(instance.elementId, moved),
      ),
    },
  };
}

/** Swap a bar with its neighbour at the same placement (pure);
 * `delta` -1 moves it earlier in the stack, +1 later. Orders at the
 * placement normalise to 0..n-1, so repeated swaps stay stable. */
export function withShellBarOrder(
  config: ShellLayoutConfig,
  id: string,
  delta: -1 | 1,
): ShellLayoutConfig {
  const bars = resolveShellBars(config);
  const current = bars.find((bar) => bar.id === id);
  if (!current) return config;
  const stack = bars
    .filter((bar) => bar.placement === current.placement)
    .sort((a, b) => a.order - b.order);
  const index = stack.findIndex((bar) => bar.id === id);
  const neighbour = stack[index + delta];
  if (!neighbour) return config;
  const swapped = [...stack];
  swapped[index] = neighbour;
  swapped[index + delta] = current;
  const orderById = new Map(swapped.map((bar, position) => [bar.id, position]));
  return {
    ...config,
    bars: bars.map((bar) =>
      orderById.has(bar.id) ? { ...bar, order: orderById.get(bar.id) ?? bar.order } : bar,
    ),
  };
}

/** Rename a user bar instance (pure); builtin labels are canonical. */
export function withShellBarLabel(
  config: ShellLayoutConfig,
  id: string,
  label: string,
): ShellLayoutConfig {
  const trimmed = label.trim();
  if (!trimmed || isBuiltinShellBar(id)) return config;
  const bars = resolveShellBars(config);
  if (!bars.some((bar) => bar.id === id)) return config;
  return {
    ...config,
    bars: bars.map((bar) => (bar.id === id ? { ...bar, label: trimmed } : bar)),
  };
}

/** True when the registry declares this element a flexible absorber
 *  (see defaultFlexShrink); fixed-content elements return false. */
export function isFlexibleShellElement(elementId: string): boolean {
  return (SHELL_ELEMENT_MAP.get(elementId)?.defaultFlexShrink ?? 0) > 0;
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
