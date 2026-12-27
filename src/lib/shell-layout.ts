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
  background?: string;
  /** Padding in px. */
  padding?: number;
  /** Border radius in px. */
  radius?: number;
  /** 0–1. */
  opacity?: number;
  /** Push to the end of the region (margin-top/left: auto). */
  marginAuto?: boolean;
}

export interface ShellElementInstance {
  instanceId: string;
  elementId: string;
  flexGrow?: number;
  flexShrink?: number;
  /** CSS flex-basis ('auto', '120px', '25%', …). */
  flexBasis?: string;
  align?: 'auto' | 'start' | 'center' | 'end' | 'stretch';
  style?: ShellElementStyle;
  props?: { text?: string };
}

export interface ShellLayoutConfig {
  version: 1;
  regions: Record<ShellRegionId, ShellElementInstance[]>;
}

export interface ShellElementDef {
  id: string;
  label: string;
  description: string;
  allowedRegions: ShellRegionId[];
  /** Separator / spacer / label can be placed many times. */
  multi?: boolean;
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
  },
  {
    id: 'secondary-panel-toggle',
    label: 'Secondary panel toggle',
    description: 'Show / hide the secondary panel area. Icon follows its location setting.',
    allowedRegions: ALL,
  },
  {
    id: 'menubar',
    label: 'Menu bar',
    description: 'File / Edit / View / panel / Window / Help menus.',
    allowedRegions: BARS,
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
  },
  {
    id: 'toolbar-actions',
    label: 'Panel actions',
    description: 'Action buttons contributed by the active panel.',
    allowedRegions: ALL,
  },
  {
    id: 'settings-button',
    label: 'Settings button',
    description: 'Opens the Settings tab.',
    allowedRegions: ALL,
  },
  {
    id: 'language-menu',
    label: 'Language menu',
    description: 'Interface language switcher.',
    allowedRegions: ALL,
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
    description: 'Pinned panel buttons (icons in bars).',
    allowedRegions: ALL,
  },
  {
    id: 'file-tree',
    label: 'Sidebar section',
    description:
      'Sidebar lower section: Files / Source Control / GitHub / Outline / Search, switched from its header dropdown.',
    allowedRegions: ['sidebar'],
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
    id: 'db-health',
    label: 'Database health',
    description: 'API / database connection state.',
    allowedRegions: ALL,
  },
  {
    id: 'panel-status',
    label: 'Panel status',
    description: 'Status items contributed by the active panel.',
    allowedRegions: ALL,
  },
  {
    id: 'active-panel',
    label: 'Active panel',
    description: 'Active panel name and open panel count.',
    allowedRegions: ALL,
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
  omnibarLocation?: string;
  languageMenuLocation?: string;
  settingsButtonLocation?: string;
  /** 'statusbar' (default) | 'header' | 'sidebar' | 'hidden'. */
  secondaryPanelToggleLocation?: string;
}

/**
 * Default shell (fresh users + layout reset): sidebar toggle and menubar in
 * the titlebar; location switcher, flex-growing omnibar and git status in
 * the status bar; pinned panels, file tree and the account menu (pinned to
 * the bottom) in the sidebar. Saved location settings still seed where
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
  const inst = (
    elementId: string,
    region: ShellRegionId,
    overrides?: Partial<ShellElementInstance>,
  ) => createShellInstance(elementId, region, overrides);
  const titlebarExtras =
    language === 'header' || settingsButton === 'header' || secondaryToggle === 'header';

  return {
    version: 1,
    regions: {
      titlebar: [
        inst('sidebar-toggle', 'titlebar'),
        inst('menubar', 'titlebar'),
        ...(omnibar === 'header'
          ? [inst('omnibar', 'titlebar', { flexGrow: 1 })]
          : titlebarExtras
            ? [inst('spacer', 'titlebar', { flexGrow: 1 })]
            : []),
        ...(language === 'header' ? [inst('language-menu', 'titlebar')] : []),
        ...(settingsButton === 'header' ? [inst('settings-button', 'titlebar')] : []),
        ...(secondaryToggle === 'header' ? [inst('secondary-panel-toggle', 'titlebar')] : []),
      ],
      statusbar: [
        inst('location-switcher', 'statusbar'),
        omnibar === 'statusbar'
          ? inst('omnibar', 'statusbar', { flexGrow: 1 })
          : inst('spacer', 'statusbar', { flexGrow: 1 }),
        inst('git-status', 'statusbar'),
        inst('clipboard-button', 'statusbar'),
        ...(settingsButton === 'statusbar' ? [inst('settings-button', 'statusbar')] : []),
        ...(language === 'statusbar' ? [inst('language-menu', 'statusbar')] : []),
        ...(secondaryToggle === 'statusbar' ? [inst('secondary-panel-toggle', 'statusbar')] : []),
      ],
      sidebar: [
        ...(omnibar === 'sidebar' ? [inst('omnibar', 'sidebar')] : []),
        inst('pinned-list', 'sidebar'),
        inst('file-tree', 'sidebar', { flexGrow: 1 }),
        ...(secondaryToggle === 'sidebar' ? [inst('secondary-panel-toggle', 'sidebar')] : []),
        inst('account-menu', 'sidebar', { style: { marginAuto: true } }),
      ],
    },
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function parseInstance(raw: unknown, region: ShellRegionId): ShellElementInstance | null {
  if (!isRecord(raw)) return null;
  const elementId = typeof raw.elementId === 'string' ? raw.elementId : '';
  const def = SHELL_ELEMENT_MAP.get(elementId);
  if (!def?.allowedRegions.includes(region)) return null;
  const instanceId =
    typeof raw.instanceId === 'string' && raw.instanceId
      ? raw.instanceId
      : createShellInstance(elementId, region).instanceId;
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
    },
    ...(typeof props.text === 'string' ? { props: { text: props.text } } : {}),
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
    for (const entry of list) {
      const instance = parseInstance(entry, region);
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
  const placed = new Set(
    SHELL_REGIONS.flatMap(({ id }) => regions[id].map((instance) => instance.elementId)),
  );
  if (!placed.has('clipboard-button') && !placed.has('secondary-panel-toggle')) {
    regions.statusbar.push(createShellInstance('clipboard-button', 'statusbar'));
    regions.statusbar.push(createShellInstance('secondary-panel-toggle', 'statusbar'));
  }
  return { version: 1, regions };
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
