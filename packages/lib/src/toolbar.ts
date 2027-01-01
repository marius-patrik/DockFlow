import { type ComponentType, useEffect, useId, useSyncExternalStore } from 'react';
import { CONTEXT_MENU_GROUP_ORDER } from './context-menu-registry';
import { getShellHost } from './shell-host/get-shell-host';
import {
  getToolbarFocus,
  mergeFocusedActions,
  subscribeToolbarFocus,
  toolbarFocusVersion,
} from './toolbar-focus';

/**
 * Toolbar hook system.
 *
 * Panels ("apps") are content-only: they register their tools here instead of
 * rendering their own toolbars / browsers. The shell (TitleBar menus + action
 * buttons, command palette, global context menu, status bar) renders the
 * contributions of the *active* panel only.
 *
 * A panel calls `useToolbarContributions(panelId, contributions)` on every
 * render with fresh closures. The registry swaps callbacks silently when the
 * structural signature (ids/labels/disabled/checked/…) is unchanged, so
 * contributions never go stale and subscribers only re-render on real changes.
 * Registrations are keyed by hook instance, so several components of one
 * panel (e.g. Database rows/structure/SQL tabs) can each contribute, and
 * everything is cleaned up on unmount.
 */

export type ToolbarIcon = ComponentType<{ className?: string }>;

export interface ToolbarAction {
  /** Stable id, unique within the panel. Ids shared with shell globals
   * (e.g. `file.save`, `edit.undo`) replace the global menu item. */
  id: string;
  label: string;
  icon?: ToolbarIcon | undefined;
  shortcut?: string | undefined;
  /** What happens when the action runs; shown in its tooltip for
   * destructive or surprising actions (UX checklist §4). */
  consequence?: string | undefined;
  disabled?: boolean | undefined;
  /** Why the item is disabled, shown beside the label in menus (UX §2
   * honest menus; a disabled item cannot show a tooltip). Required
   * whenever `disabled` is true — audited by `menuHonestyIssues`. */
  disabledReason?: string | undefined;
  /** Rendered as a checkbox menu item when defined. */
  checked?: boolean;
  destructive?: boolean;
  separatorBefore?: boolean;
  onSelect?: () => void;
  submenu?: ToolbarAction[] | undefined;
  /**
   * Context-menu grouping. `'primary'` (or `priority >= 100`) renders
   * top-level in the right-click menu; anything else goes into a submenu
   * named by the group (default `'Panel'`). Canonical group order is
   * `CONTEXT_MENU_GROUP_ORDER` in context-menu-registry.ts — custom
   * groups follow.
   */
  group?: string | undefined;
  /**
   * Higher renders first within its group; `>= 100` promotes to
   * top-level. In the global toolbar, higher priority survives
   * narrow-width overflow into the "More" menu (UX §20 Shell).
   */
  priority?: number;
}

export interface ContextActionGroup {
  name: string;
  items: ToolbarAction[];
}

/**
 * Split context-menu contributions into top-level (primary) actions and
 * named submenu groups, so the right-click menu stays short no matter how
 * much a panel registers. If a panel marks nothing primary, its first
 * action (highest priority, then registration order) is promoted so the
 * most relevant action is always one click away.
 */
export function groupContextActions(
  items: ToolbarAction[],
  groupOrder?: string[],
): {
  primary: ToolbarAction[];
  groups: ContextActionGroup[];
} {
  const sorted = items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => (b.item.priority ?? 0) - (a.item.priority ?? 0) || a.index - b.index)
    .map(({ item }) => item);
  const primary = sorted.filter((item) => item.group === 'primary' || (item.priority ?? 0) >= 100);
  const rest = sorted.filter((item) => !primary.includes(item));
  if (primary.length === 0 && rest.length > 0) primary.push(rest.shift() as ToolbarAction);
  const byGroup = new Map<string, ToolbarAction[]>();
  for (const item of rest) {
    const name = item.group && item.group !== 'primary' ? item.group : 'Panel';
    const bucket = byGroup.get(name);
    if (bucket) bucket.push(item);
    else byGroup.set(name, [item]);
  }
  const groups = [...byGroup.entries()]
    .map(([name, groupItems]) => ({ name, items: groupItems }))
    .sort((a, b) => {
      // User groupOrder (context-menu customization) wins; canonical
      // order is the fallback for groups it doesn't mention.
      const rank = (name: string) => {
        const custom = groupOrder?.indexOf(name) ?? -1;
        if (custom !== -1) return custom;
        const index = (CONTEXT_MENU_GROUP_ORDER as readonly string[]).indexOf(name);
        return (groupOrder?.length ?? 0) + (index === -1 ? CONTEXT_MENU_GROUP_ORDER.length : index);
      };
      return rank(a.name) - rank(b.name) || a.name.localeCompare(b.name);
    });
  return { primary, groups };
}

/** One entry in a status item's picker menu (branch/indentation/…). */
export interface ToolbarStatusMenuItem {
  id: string;
  label: string;
  /** Rendered with a check mark when true (current value). */
  checked?: boolean;
  disabled?: boolean;
  separatorBefore?: boolean;
  onSelect?: () => void;
}

/** Detail popover content for a status item (UX §20 Shell). */
export interface ToolbarStatusDetail {
  title?: string | undefined;
  description?: string | undefined;
  rows?: { label: string; value: string }[] | undefined;
}

export interface ToolbarStatusItem {
  id: string;
  label: string;
  /**
   * Click opens a detail popover explaining the item (rows of
   * label/value); combined with `onSelect`, the popover carries the
   * action as a button. A picker `menu` takes precedence.
   */
  detail?: ToolbarStatusDetail | undefined;
  icon?: ToolbarIcon | undefined;
  /** Click action; items with one render as status-bar buttons. */
  /**
   * Picker menu opened on click instead of `onSelect` — the general
   * status-bar picker mechanism (VS Code branch/indentation/encoding/
   * language pickers), rendered by the panel-status element.
   */
  menu?: ToolbarStatusMenuItem[] | undefined;
  onSelect?: (() => void) | undefined;
  /** Custom tooltip text (never native title=). */
  tooltip?: string | undefined;
  /**
   * Narrow-window shedding priority (UX §20 Shell): higher survives
   * longer as the status bar narrows; absent reads as 0 (sheds first).
   * See `statusItemShedClass`.
   */
  priority?: number | undefined;
}

export interface ToolbarContributions {
  /** Items appended to the shell File / Edit / View menus. */
  menus?: {
    file?: ToolbarAction[];
    edit?: ToolbarAction[] | undefined;
    view?: ToolbarAction[];
    /** Optional panel-named menu (e.g. "Git", "Database") between View and Window. */
    panel?: { label: string; items: ToolbarAction[] };
  };
  /** Icon buttons on the right side of the titlebar. */
  actions?: ToolbarAction[];
  /** Items for the global right-click menu while this panel is active. */
  context?: ToolbarAction[];
  /** Items shown in the status bar while the panel is active. */
  status?: ToolbarStatusItem[];
}

export interface MergedContributions {
  menus: {
    file: ToolbarAction[];
    edit: ToolbarAction[];
    view: ToolbarAction[];
    panel: { label: string; items: ToolbarAction[] } | null;
  };
  /** Focused-target actions merged ahead of panel actions (focused wins). */
  actions: ToolbarAction[];
  context: ToolbarAction[];
  status: ToolbarStatusItem[];
  /** Focused target inside the active panel, for the toolbar chip. */
  focus: { key: string; type: string; label: string } | null;
}

interface Registration {
  panelIds: string[];
  contributions: ToolbarContributions;
  signature: string;
}

const registrations = new Map<string, Registration>();
const listeners = new Set<() => void>();
let version = 0;

function emit() {
  version += 1;
  for (const listener of listeners) listener();
}

function signatureOf(panelIds: string[], contributions: ToolbarContributions): string {
  return JSON.stringify({ panelIds, contributions }, (key, value: unknown) =>
    key === 'onSelect' || key === 'icon' ? undefined : value,
  );
}

/**
 * Register this component's toolbar contributions for a panel instance.
 * `panelId` is the Dockview panel id (e.g. 'git', 'data', 'editor:packages/client/src/App.tsx');
 * pass an array when one component serves several ids (legacy editor panel).
 */
export function useToolbarContributions(
  panelId: string | string[],
  contributions: ToolbarContributions,
) {
  const instanceKey = useId();
  const panelIds = Array.isArray(panelId) ? panelId : [panelId];
  const signature = signatureOf(panelIds, contributions);

  // Runs after every render: always store the latest closures, but only
  // notify subscribers when the visible structure actually changed.
  useEffect(() => {
    const existing = registrations.get(instanceKey);
    registrations.set(instanceKey, { panelIds, contributions, signature });
    if (!existing || existing.signature !== signature) emit();
  });

  useEffect(
    () => () => {
      if (registrations.delete(instanceKey)) emit();
    },
    [instanceKey],
  );
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function mergedFor(activePanelId: string | null): MergedContributions {
  const merged: MergedContributions = {
    menus: { file: [], edit: [], view: [], panel: null },
    actions: [],
    context: [],
    status: [],
    focus: null,
  };
  if (!activePanelId) return merged;
  for (const registration of registrations.values()) {
    if (!registration.panelIds.includes(activePanelId)) continue;
    const { menus, actions, context, status } = registration.contributions;
    if (menus?.file) merged.menus.file.push(...menus.file);
    if (menus?.edit) merged.menus.edit.push(...menus.edit);
    if (menus?.view) merged.menus.view.push(...menus.view);
    if (menus?.panel) {
      if (merged.menus.panel?.label === menus.panel.label) {
        merged.menus.panel.items.push(...menus.panel.items);
      } else if (!merged.menus.panel) {
        merged.menus.panel = { label: menus.panel.label, items: [...menus.panel.items] };
      } else {
        // Different panel-menu label from a sub-component: append as submenu.
        merged.menus.panel.items.push({
          id: `panel-menu-${menus.panel.label}`,
          label: menus.panel.label,
          submenu: menus.panel.items,
        });
      }
    }
    if (actions) merged.actions.push(...actions);
    if (context) merged.context.push(...context);
    if (status) merged.status.push(...status);
  }
  // Focused-target layer: actions for the thing focused inside this
  // panel render ahead of the panel's own (.agents/requirements/global-toolbar.md).
  const focus = getToolbarFocus();
  if (focus && focus.panelId === activePanelId) {
    merged.focus = { key: focus.key, type: focus.type, label: focus.label };
    merged.actions = mergeFocusedActions(focus.actions, merged.actions);
  }
  return merged;
}

let cachedVersion = -1;
let cachedFocusVersion = -1;
let cachedActive: string | null = null;
let cachedMerged: MergedContributions = mergedFor(null);

/** Contributions of the currently active panel, merged across components. */
function subscribeActivePanel(listener: () => void): () => void {
  return getShellHost().subscribeActivePanel(() => listener());
}

function activePanelSnapshot(): string | null {
  return getShellHost().activePanelId();
}

export function useActiveToolbarContributions(): MergedContributions {
  const activePanelId = useSyncExternalStore(
    subscribeActivePanel,
    activePanelSnapshot,
    activePanelSnapshot,
  );
  useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
  const focusVersion = useSyncExternalStore(
    subscribeToolbarFocus,
    toolbarFocusVersion,
    toolbarFocusVersion,
  );
  if (
    cachedVersion !== version ||
    cachedFocusVersion !== focusVersion ||
    cachedActive !== activePanelId
  ) {
    cachedVersion = version;
    cachedFocusVersion = focusVersion;
    cachedActive = activePanelId;
    cachedMerged = mergedFor(activePanelId);
  }
  return cachedMerged;
}

/** Contributions of one panel instance, reactive — the per-panel
 * toolbar fallback renders these inside the panel itself. */
const cachedFor = new Map<
  string,
  { version: number; focusVersion: number; merged: MergedContributions }
>();

export function useToolbarContributionsFor(panelId: string): MergedContributions {
  const currentVersion = useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
  const focusVersion = useSyncExternalStore(
    subscribeToolbarFocus,
    toolbarFocusVersion,
    toolbarFocusVersion,
  );
  const cached = cachedFor.get(panelId);
  if (cached && cached.version === currentVersion && cached.focusVersion === focusVersion) {
    return cached.merged;
  }
  const merged = mergedFor(panelId);
  cachedFor.set(panelId, { version: currentVersion, focusVersion, merged });
  return merged;
}

/** Contributions of a specific panel (not just the active one) — the
 * context menu uses this when the right-click target belongs to a
 * non-active panel/tab. */
export function getToolbarContributions(panelId: string | null): MergedContributions {
  return mergedFor(panelId);
}

/** Merge shell-global menu items with panel contributions; a contribution
 * whose id matches a global replaces it in place. */
export function mergeMenuItems(
  globals: ToolbarAction[],
  contributions: ToolbarAction[],
): ToolbarAction[] {
  const byId = new Map(contributions.map((item) => [item.id, item]));
  const merged = globals.map((item) => byId.get(item.id) ?? item);
  for (const item of contributions) {
    if (!globals.some((global) => global.id === item.id)) merged.push(item);
  }
  return merged;
}

export interface FlatToolbarAction {
  action: ToolbarAction;
  /** Breadcrumb of submenu labels, e.g. "Tables" for a table entry. */
  path: string[];
}

/** Leaf actions of a contribution set, for palette / context menu search. */
export function flattenToolbarActions(contributions: MergedContributions): FlatToolbarAction[] {
  const leaves: FlatToolbarAction[] = [];
  const seen = new Set<string>();
  const walk = (items: ToolbarAction[], path: string[]) => {
    for (const item of items) {
      if (item.submenu && item.submenu.length > 0) {
        walk(item.submenu, [...path, item.label]);
      } else if (item.onSelect && !seen.has(item.id)) {
        seen.add(item.id);
        leaves.push({ action: item, path });
      }
    }
  };
  walk(contributions.menus.file, []);
  walk(contributions.menus.edit, []);
  walk(contributions.menus.view, []);
  if (contributions.menus.panel) walk(contributions.menus.panel.items, []);
  walk(contributions.actions, []);
  walk(contributions.context, []);
  return leaves;
}

/** Run a registered action of a named panel by id. */
export function runToolbarAction(panelId: string | null, actionId: string): boolean {
  const leaves = flattenToolbarActions(mergedFor(panelId));
  const found = leaves.find(({ action }) => action.id === actionId && !action.disabled);
  if (!found) return false;
  found.action.onSelect?.();
  return true;
}

/** Run a registered action of the active panel by id (keybindings). */
export function runActiveToolbarAction(actionId: string): boolean {
  return runToolbarAction(getShellHost().activePanelId(), actionId);
}
