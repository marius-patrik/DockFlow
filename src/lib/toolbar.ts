import { type ComponentType, useEffect, useId, useSyncExternalStore } from 'react';
import { useAppStore } from '@/store/app-store';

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
  icon?: ToolbarIcon;
  shortcut?: string;
  disabled?: boolean;
  /** Rendered as a checkbox menu item when defined. */
  checked?: boolean;
  destructive?: boolean;
  separatorBefore?: boolean;
  onSelect?: () => void;
  submenu?: ToolbarAction[];
}

export interface ToolbarStatusItem {
  id: string;
  label: string;
  icon?: ToolbarIcon;
}

export interface ToolbarContributions {
  /** Items appended to the shell File / Edit / View menus. */
  menus?: {
    file?: ToolbarAction[];
    edit?: ToolbarAction[];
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
  actions: ToolbarAction[];
  context: ToolbarAction[];
  status: ToolbarStatusItem[];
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
 * `panelId` is the Dockview panel id (e.g. 'git', 'data', 'editor:src/App.tsx');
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
  return merged;
}

let cachedVersion = -1;
let cachedActive: string | null = null;
let cachedMerged: MergedContributions = mergedFor(null);

/** Contributions of the currently active panel, merged across components. */
export function useActiveToolbarContributions(): MergedContributions {
  const activePanelId = useAppStore((state) => state.activePanelId);
  useSyncExternalStore(
    subscribe,
    () => version,
    () => version,
  );
  if (cachedVersion !== version || cachedActive !== activePanelId) {
    cachedVersion = version;
    cachedActive = activePanelId;
    cachedMerged = mergedFor(activePanelId);
  }
  return cachedMerged;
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

/** Run a registered action of the active panel by id (keybindings). */
export function runActiveToolbarAction(actionId: string): boolean {
  const activePanelId = useAppStore.getState().activePanelId;
  const leaves = flattenToolbarActions(mergedFor(activePanelId));
  const found = leaves.find(({ action }) => action.id === actionId && !action.disabled);
  if (!found) return false;
  found.action.onSelect?.();
  return true;
}
