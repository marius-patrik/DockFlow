import { CONTEXT_MENU_GROUP_ORDER } from '@dockflow/lib/context-menu-registry';
import type { ComponentType } from 'react';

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

export const CONTEXT_GROUP_ORDER: readonly string[] = CONTEXT_MENU_GROUP_ORDER;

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

export const registrations = new Map<string, Registration>();

export const listeners = new Set<() => void>();

/** Mutable toolbar version shared by the split toolbar units. */
export const toolbarState: { version: number } = { version: 0 };

/** Contributions of one panel instance, reactive — the per-panel
 * toolbar fallback renders these inside the panel itself. */
export const cachedFor = new Map<
  string,
  { version: number; focusVersion: number; merged: MergedContributions }
>();

export interface FlatToolbarAction {
  action: ToolbarAction;
  /** Breadcrumb of submenu labels, e.g. "Tables" for a table entry. */
  path: string[];
}
export { flattenToolbarActions } from './flatten-toolbar-actions';
export { mergeMenuItems } from './merge-menu-items';
export { runActiveToolbarAction } from './run-active-toolbar-action';
export { runToolbarAction } from './run-toolbar-action';
export { useActiveToolbarContributions } from './use-active-toolbar-contributions';
export { useToolbarContributions } from './use-toolbar-contributions';
