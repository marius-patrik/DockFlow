import { omitUndefined } from '../omit-undefined';
import type { ShellLayoutConfig, ShellRegionId } from '../shell-layout';
import { isShellRegionHidden, resolveShellBars } from '../shell-layout';
import { shellRegionNode } from './layout-document-from-shell-layout';
import { parseLayoutDocument } from './parse-layout-document';
import type { JsonValue, LayoutDocument, LayoutNode, LayoutSplitNode } from './types';

/**
 * Whole-shell declarative tree (migration slice 2): every structural
 * placement that used to be hardcoded or encoded in placement settings
 * becomes a node — sidebar split (side/width/collapsible), secondary
 * sidebar/panel areas, pinned-apps placements, inset vs full-width
 * bars, floating omnibar/dock, and the overlay layer (notifications,
 * dialog host, coach marks). Placement settings are read once as
 * migration seeds and recorded in `settings` so the seed is lossless;
 * the tree is the structure from then on. Pure data: the renderer
 * (slice 1) renders it, edit mode edits it, profiles ship it.
 * Contract: .agents/requirements/declarative-layout.md
 */

/** Element ids the whole-shell tree adds beyond the shell registry. */
export const WHOLE_SHELL_ELEMENT_IDS = [
  'secondary-sidebar-area',
  'secondary-panel-area',
  'notifications',
  'dialog-host',
  'coach-marks',
] as const;

/** Placement settings consumed as migration seeds for the tree. */
export const WHOLE_SHELL_SEED_KEYS = [
  'appearance.sidebarPosition',
  'appearance.sidebarWidth',
  'appearance.sidebarVisible',
  'appearance.titlebarPlacement',
  'appearance.statusbarPlacement',
  'general.secondarySidebarEnabled',
  'general.secondarySidebarSide',
  'general.secondarySidebarWidth',
  'general.secondaryPanelEnabled',
  'general.secondaryPanelLocation',
  'general.pinnedPlacement',
  'general.activityBarSide',
  'general.pinnedDockPosition',
  'general.omnibarLocation',
  'appearance.tabBarPosition',
] as const;

export interface WholeShellSeeds {
  sidebarPosition?: string | undefined;
  sidebarWidth?: number | undefined;
  sidebarVisible?: boolean | undefined;
  titlebarPlacement?: string | undefined;
  statusbarPlacement?: string | undefined;
  secondarySidebarEnabled?: boolean | undefined;
  secondarySidebarSide?: string | undefined;
  secondarySidebarWidth?: number | undefined;
  secondaryPanelEnabled?: boolean | undefined;
  secondaryPanelLocation?: string | undefined;
  pinnedPlacement?: string | undefined;
  activityBarSide?: string | undefined;
  pinnedDockPosition?: string | undefined;
  omnibarLocation?: string | undefined;
  tabBarPosition?: string | undefined;
}

function px(value: number | undefined, fallback: number): string {
  return `${typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : fallback}px`;
}

export function wholeShellLayoutDocument(
  config: ShellLayoutConfig,
  seeds: WholeShellSeeds = {},
): LayoutDocument {
  const regionVisible = (region: ShellRegionId) =>
    !isShellRegionHidden(config, region) &&
    (region !== 'sidebar' || seeds.sidebarVisible !== false);
  const bars = resolveShellBars(config);
  const barItems = (id: string) => (config.regions[id] ?? []).length;
  const detached: LayoutNode[] = bars
    .filter(({ id }) => !regionVisible(id))
    .map(({ id }) => shellRegionNode(config, id));
  // Generic bar instances (#1897): top/bottom bars stack in order;
  // empty non-title bars render nothing. Side bars (activity bar,
  // user left/right bars) become panes around the centre below.
  const topBars = bars
    .filter(
      (bar) =>
        bar.placement === 'top' &&
        regionVisible(bar.id) &&
        (bar.id === 'titlebar' || barItems(bar.id) > 0),
    )
    .sort((a, b) => a.order - b.order);
  const bottomBars = bars
    .filter(
      (bar) =>
        bar.placement === 'bottom' &&
        regionVisible(bar.id) &&
        (bar.id === 'statusbar' || barItems(bar.id) > 0),
    )
    .sort((a, b) => a.order - b.order);

  // Window area, split with the secondary panel area on its edge.
  const windowArea: LayoutNode = omitUndefined({
    windowArea: true as const,
    id: 'window-area',
    extra: seeds.tabBarPosition ? { tabBarPosition: seeds.tabBarPosition } : undefined,
  });
  const secondaryPanel: LayoutNode = { element: 'secondary-panel-area', id: 'secondary-panel' };
  let center: LayoutNode = windowArea;
  if (seeds.secondaryPanelEnabled !== false) {
    const location = seeds.secondaryPanelLocation ?? 'bottom';
    const vertical = location === 'top' || location === 'bottom';
    const panelFirst = location === 'top' || location === 'left';
    const panes = panelFirst
      ? [{ node: secondaryPanel, collapsible: true }, { node: windowArea }]
      : [{ node: windowArea }, { node: secondaryPanel, collapsible: true }];
    center = {
      split: vertical ? 'vertical' : 'horizontal',
      id: 'window-split',
      panes,
    } satisfies LayoutSplitNode;
  }

  // Inset bars live in the centre column beside the sidebar; full-width
  // bars span the whole shell (added outside the main split below).
  const centreColumn: LayoutNode[] = [];
  if (seeds.titlebarPlacement !== 'full')
    for (const bar of topBars) centreColumn.push(shellRegionNode(config, bar.id));
  centreColumn.push(center);
  if (seeds.statusbarPlacement !== 'full')
    for (const bar of bottomBars) centreColumn.push(shellRegionNode(config, bar.id));
  const centre: LayoutNode =
    centreColumn.length === 1
      ? (centreColumn[0] ?? center)
      : { container: 'column', id: 'centre-column', children: centreColumn };

  // Main split: sidebar and secondary sidebar panes around the centre,
  // ordered by their configured sides.
  const leftPanes: LayoutSplitNode['panes'] = [];
  const rightPanes: LayoutSplitNode['panes'] = [];
  if (regionVisible('sidebar')) {
    const pane = {
      node: shellRegionNode(config, 'sidebar'),
      size: { basis: px(seeds.sidebarWidth, 256) },
      collapsible: true,
    };
    (seeds.sidebarPosition === 'left' ? leftPanes : rightPanes).push(pane);
  }
  if (seeds.secondarySidebarEnabled !== false) {
    const pane = {
      node: { element: 'secondary-sidebar-area', id: 'secondary-sidebar' } as LayoutNode,
      size: { basis: px(seeds.secondarySidebarWidth, 280) },
      collapsible: true,
    };
    (seeds.secondarySidebarSide === 'right' ? rightPanes : leftPanes).push(pane);
  }
  for (const bar of bars
    .filter(
      (entry) =>
        entry.id !== 'sidebar' &&
        (entry.placement === 'left' || entry.placement === 'right' || entry.placement === 'side') &&
        regionVisible(entry.id) &&
        barItems(entry.id) > 0,
    )
    .sort((a, b) => a.order - b.order)) {
    const side =
      bar.placement === 'left' || bar.placement === 'right'
        ? bar.placement
        : seeds.activityBarSide === 'right'
          ? 'right'
          : 'left';
    (side === 'left' ? leftPanes : rightPanes).push({
      node: shellRegionNode(config, bar.id),
      collapsible: true,
    });
  }
  // Pinned apps: sidebar placement is already an element in the sidebar
  // region; activity-bar placements become their own pane/row, the
  // floating dock joins the overlay layer, hidden detaches losslessly.
  const pinned = seeds.pinnedPlacement ?? 'sidebar';
  const overlayChildren: LayoutNode[] = [
    { element: 'notifications', id: 'notifications' },
    { element: 'dialog-host', id: 'dialog-host' },
    { element: 'coach-marks', id: 'coach-marks' },
  ];
  const shellColumn: LayoutNode[] = [];
  if (pinned === 'activity-bar') {
    const pane = {
      node: {
        element: 'pinned-list',
        id: 'activity-bar',
        props: { placement: pinned, activityBarSide: seeds.activityBarSide ?? 'left' },
      } as LayoutNode,
      collapsible: true,
    };
    (seeds.sidebarPosition === 'right' ? rightPanes : leftPanes).unshift(pane);
  } else if (pinned === 'dock-floating' || pinned === 'floating-dock') {
    // Canonical placement value is `dock-floating` (settings schema);
    // `floating-dock` is the node id and an accepted legacy seed.
    overlayChildren.push({
      element: 'pinned-list',
      id: 'floating-dock',
      props: { placement: 'dock-floating', dockPosition: seeds.pinnedDockPosition ?? 'bottom' },
    });
  } else if (pinned === 'hidden') {
    detached.push({ element: 'pinned-list', id: 'pinned-list', props: { placement: pinned } });
  }
  if (seeds.omnibarLocation === 'floating') {
    overlayChildren.push({ element: 'omnibar', id: 'omnibar-floating', props: { floating: true } });
  }

  const main: LayoutNode =
    leftPanes.length + rightPanes.length === 0
      ? centre
      : {
          split: 'horizontal',
          id: 'main-split',
          panes: [...leftPanes, { node: centre }, ...rightPanes],
        };
  if (seeds.titlebarPlacement === 'full')
    for (const bar of topBars) shellColumn.push(shellRegionNode(config, bar.id));
  if (pinned === 'activity-bar-top')
    shellColumn.push({
      element: 'pinned-list',
      id: 'activity-bar',
      props: { placement: pinned },
    });
  shellColumn.push(main);
  if (pinned === 'activity-bar-bottom')
    shellColumn.push({
      element: 'pinned-list',
      id: 'activity-bar',
      props: { placement: pinned },
    });
  if (seeds.statusbarPlacement === 'full')
    for (const bar of bottomBars) shellColumn.push(shellRegionNode(config, bar.id));

  const seedSettings: Record<string, JsonValue> = {};
  const seedValues: Record<string, unknown> = {
    'appearance.sidebarPosition': seeds.sidebarPosition,
    'appearance.sidebarWidth': seeds.sidebarWidth,
    'appearance.sidebarVisible': seeds.sidebarVisible,
    'appearance.titlebarPlacement': seeds.titlebarPlacement,
    'appearance.statusbarPlacement': seeds.statusbarPlacement,
    'general.secondarySidebarEnabled': seeds.secondarySidebarEnabled,
    'general.secondarySidebarSide': seeds.secondarySidebarSide,
    'general.secondarySidebarWidth': seeds.secondarySidebarWidth,
    'general.secondaryPanelEnabled': seeds.secondaryPanelEnabled,
    'general.secondaryPanelLocation': seeds.secondaryPanelLocation,
    'general.pinnedPlacement': seeds.pinnedPlacement,
    'general.activityBarSide': seeds.activityBarSide,
    'general.pinnedDockPosition': seeds.pinnedDockPosition,
    'general.omnibarLocation': seeds.omnibarLocation,
    'appearance.tabBarPosition': seeds.tabBarPosition,
  };
  for (const key of WHOLE_SHELL_SEED_KEYS) {
    const value = seedValues[key];
    if (value !== undefined) seedSettings[key] = value as JsonValue;
  }

  // Normalise through the parser: derived tree carries no undefined
  // fields, identical in shape to an explicit shipped tree.
  return parseLayoutDocument({
    kind: 'layout',
    version: 1,
    root: {
      container: 'stack',
      id: 'root',
      children: [
        { container: 'column', id: 'shell', children: shellColumn },
        { container: 'overlay', id: 'overlay-layer', children: overlayChildren },
      ],
    },
    settings: Object.keys(seedSettings).length ? seedSettings : undefined,
    detached: detached.length ? detached : undefined,
  });
}
