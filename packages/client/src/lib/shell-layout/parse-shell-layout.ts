import { createShellInstance } from './create-shell-instance';
import { isRecord } from './is-record';
import { parseInstance } from './parse-instance';
import {
  type BuiltinShellRegionId,
  parseShellBars,
  SHELL_ELEMENT_MAP,
  type ShellElementInstance,
  type ShellLayoutConfig,
} from './shell-element-catalogue';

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
        const items = regions[id] ?? [];
        const index = items.findIndex((entry) => entry.elementId === elementId);
        if (index >= 0) return items.splice(index, 1)[0];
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
  // v10 -> v11 (#1897): bar instances persist (activity bar + any
  // user-added bars); older layouts gain the builtin set, items stay.
  return { version: 11, bars, regions, ...(hiddenRegions.length ? { hiddenRegions } : {}) };
}
