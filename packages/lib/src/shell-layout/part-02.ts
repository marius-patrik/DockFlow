/** Part 2 of 2 — split from ../shell-layout.ts; entry re-exports all parts. */
import type {
  BuiltinShellRegionId,
  ShellBarInstance,
  ShellElementInstance,
  ShellLayoutConfig,
  ShellRegionId,
} from './part-01';
import {
  createShellInstance,
  isElementAllowedInBar,
  isRecord,
  parseShellBars,
  resolveShellBars,
  SHELL_ELEMENT_MAP,
  withShellRegionVisible,
} from './part-01';

export function parseInstance(
  raw: unknown,
  region: ShellRegionId,
  index: number,
  bar?: ShellBarInstance,
): ShellElementInstance | null {
  if (!isRecord(raw)) return null;
  const elementId = typeof raw.elementId === 'string' ? raw.elementId : '';
  const def = SHELL_ELEMENT_MAP.get(elementId);
  if (!def) return null;
  if (bar ? !isElementAllowedInBar(elementId, bar) : !def.allowedRegions.includes(region))
    return null;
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
    // Fixed-content elements (no declared shrink, or a declared 0)
    // stay intrinsic even in stored layouts saved before the contract
    // existed, whose instances still carry flexShrink: 1 (#1853/#1854);
    // only declared flexible absorbers keep a stored shrink.
    flexShrink:
      (def.defaultFlexShrink ?? 0) === 0 ? 0 : num(raw.flexShrink, def.defaultFlexShrink ?? 1),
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
  const bars = parseShellBars(raw.bars);
  const regions = {} as Record<BuiltinShellRegionId, ShellElementInstance[]> &
    Record<string, ShellElementInstance[]>;
  for (const bar of bars) {
    const region = bar.id;
    const list = Array.isArray(raw.regions[region]) ? raw.regions[region] : [];
    regions[region] = [];
    for (const [index, entry] of list.entries()) {
      const instance = parseInstance(entry, region, index, bar);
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
  // Migration (pre-v1 only, #1898): layouts saved before the clipboard
  // element existed may also lack the secondary-panel toggle (invisible
  // button bug). Append both once for those layouts. Any versioned
  // layout that lacks them removed them deliberately — removal must
  // persist, so never re-add on versioned configs.
  const hiddenRegions = bars
    .map(({ id }) => id)
    .filter((id) => Array.isArray(raw.hiddenRegions) && raw.hiddenRegions.includes(id));
  const statusbarHidden = hiddenRegions.includes('statusbar');
  const placed = new Set(
    bars.flatMap(({ id }) => (regions[id] ?? []).map((instance) => instance.elementId)),
  );
  if (
    !statusbarHidden &&
    !(typeof raw.version === 'number' && raw.version >= 1) &&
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
  // Migration (v8 -> v9, Dockflow layout 2026-12-29): host selector
  // moves into the account menu, location selector + chevron into the
  // omnibar, omnibar into the titlebar after a separator and before
  // the global toolbar, repo selector into the titlebar. Applied once;
  // every element can be moved back in shell layout edit mode.
  if (!(typeof raw.version === 'number' && raw.version >= 9)) {
    const take = (elementId: string) => {
      for (const { id } of bars) {
        const index = (regions[id] ?? []).findIndex((entry) => entry.elementId === elementId);
        if (index >= 0) return regions[id]!.splice(index, 1)[0];
      }
      return undefined;
    };
    take('host-switcher');
    take('location-switcher');
    // Decorative chevrons that separated host/repo/location in the bar.
    regions.statusbar = regions.statusbar.filter(
      (entry) => !entry.elementId.startsWith('chevron-'),
    );
    const repo = take('repo-selector');
    if (repo) {
      const menubarIndex = regions.titlebar.findIndex((entry) => entry.elementId === 'menubar');
      regions.titlebar.splice(menubarIndex + 1, 0, repo);
    }
    const omnibar = take('omnibar');
    if (omnibar) {
      const toolbarIndex = regions.titlebar.findIndex(
        (entry) => entry.elementId === 'toolbar-actions',
      );
      const at = toolbarIndex >= 0 ? toolbarIndex : regions.titlebar.length;
      regions.titlebar.splice(
        at,
        0,
        createShellInstance('separator', 'titlebar', { instanceId: 'separator@titlebar' }),
        { ...omnibar, flexGrow: 1 },
      );
    }
  }
  // v9 -> v10 (#1897): the generic toolbar bar instance now exists.
  // Saved/profile layouts keep their items where they are (other
  // profiles keep the toolbar in the titlebar); the Dockflow profile
  // data and the fresh default place the global toolbar in the new
  // bar. An empty toolbar bar renders nothing outside edit mode.
  return { version: 11, bars, regions, ...(hiddenRegions.length ? { hiddenRegions } : {}) };
}

export function isShellElementPlaced(config: ShellLayoutConfig, elementId: string): boolean {
  return resolveShellBars(config).some(({ id }) =>
    (config.regions[id] ?? []).some((instance) => instance.elementId === elementId),
  );
}

export function findShellInstance(
  config: ShellLayoutConfig,
  instanceId: string,
): { region: ShellRegionId; index: number; instance: ShellElementInstance } | null {
  for (const { id: region } of resolveShellBars(config)) {
    const list = config.regions[region] ?? [];
    const index = list.findIndex((entry) => entry.instanceId === instanceId);
    if (index >= 0) return { region, index, instance: list[index]! };
  }
  return null;
}

/** Config with one element instance removed (pure; caller persists). */
export function removeShellInstance(
  config: ShellLayoutConfig,
  instanceId: string,
): ShellLayoutConfig {
  const regions = { ...config.regions };
  for (const { id } of resolveShellBars(config)) {
    regions[id] = (regions[id] ?? []).filter((entry) => entry.instanceId !== instanceId);
  }
  return { ...config, regions };
}

/** First placed instance of an element, wherever it lives. */
export function findShellElementInstance(
  config: ShellLayoutConfig,
  elementId: string,
): { region: ShellRegionId; index: number; instance: ShellElementInstance } | null {
  for (const { id: region } of resolveShellBars(config)) {
    const list = config.regions[region] ?? [];
    const index = list.findIndex((entry) => entry.elementId === elementId);
    if (index >= 0) return { region, index, instance: list[index]! };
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
  if (existing && (config.regions[region] ?? []).some((entry) => entry.elementId === elementId)) {
    return withShellRegionVisible(config, region, true);
  }
  const without = existing ? removeShellInstance(config, existing.instanceId) : config;
  const instance =
    existing ?? createShellInstance(elementId, region, { instanceId: `${elementId}@${region}` });
  const moved: ShellLayoutConfig = {
    ...without,
    regions: { ...without.regions, [region]: [...(without.regions[region] ?? []), instance] },
  };
  return withShellRegionVisible(moved, region, true);
}
/** Location setting value -> shell region (null = not placed in chrome). */
export function shellRegionForLocation(value: unknown): ShellRegionId | null {
  if (value === 'header' || value === 'titlebar') return 'titlebar';
  if (value === 'statusbar' || value === 'sidebar') return value;
  return null;
}
