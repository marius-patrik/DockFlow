import {
  CONTEXT_MENU_GROUP_ORDER,
  CONTEXT_MENU_SECTIONS,
  EXPLORER_CONTEXT_ACTIONS,
  EXPLORER_CONTEXT_MENU_SECTIONS,
} from './context-menu-registry';
import type { ToolbarAction } from './toolbar';

export {
  CONTEXT_MENU_CONTEXT_SECTIONS,
  CONTEXT_MENU_GROUP_ORDER,
  CONTEXT_MENU_SECTIONS,
  type ContextMenuSectionId,
  contextMenuSectionsForContext,
  EXPLORER_CONTEXT_ACTIONS,
  EXPLORER_CONTEXT_MENU_SECTIONS,
  type ExplorerContextActionDefault,
  explorerActionGroup,
} from './context-menu-registry';

/**
 * Context-menu customization layer.
 *
 * Hook contributions (useContextActions / useToolbarContributions) remain
 * the source of actions. This config — stored in settings as
 * `general.contextMenu` (localStorage + Postgres per account) and shipped
 * in profile folders as `context-menu.yaml`, a stackable theme layer —
 * filters, renames, reorders and regroups them per target type, and adds
 * user-defined custom actions.
 *
 * Shape:
 * {
 *   "version": 1,
 *   "targets": {
 *     "file": {
 *       "hidden": ["file.delete"],
 *       "order": ["file.open", "custom:git-status"],
 *       "labels": { "file.rename": "Rename…" },
 *       "groups": { "file.copy-path": "Paths" },
 *       "groupOrder": ["Paths", "Panel"],
 *       "groupLabels": { "Panel": "File tools" }
 *     },
 *     "*": { …applies to every target… }
 *   },
 *   "customActions": [
 *     { "id": "git-status", "label": "Git status", "kind": "shell",
 *       "value": "git status", "targets": ["file", "folder"] }
 *   ]
 * }
 *
 * Group "primary" renders top-level; any other group name is a submenu.
 * Custom action kinds: command (keybinding/palette command id), panel
 * (panel id), file (workspace path), url, shell (run in terminal).
 * Values may use {path} {name} {label} {href} {src} {panelId} templates
 * filled from the clicked target's payload.
 */

export type CustomActionKind = 'command' | 'panel' | 'file' | 'url' | 'shell';

export interface ContextMenuCustomAction {
  id: string;
  label: string;
  kind: CustomActionKind;
  value: string;
  /** Submenu group; omitted/'primary' = top-level. */
  group?: string | undefined;
  /** Target types this action appears for; omitted/['*'] = everywhere. */
  targets?: string[] | undefined;
  /** Ask before running (shell actions default to asking in the editor). */
  confirm?: boolean | undefined;
}

export interface ContextMenuTargetConfig {
  hidden?: string[] | undefined;
  order?: string[] | undefined;
  labels?: Record<string, string> | undefined;
  groups?: Record<string, string> | undefined;
  groupOrder?: string[] | undefined;
  groupLabels?: Record<string, string> | undefined;
  /** Ordered menu section ids; unlisted sections keep canonical order after. */
  sections?: string[] | undefined;
  /** Menu sections omitted for this scope (clipboard can never be hidden). */
  hiddenSections?: string[] | undefined;
  /** Sections rendered flat at root instead of as a submenu. */
  rootSections?: string[] | undefined;
}

export interface ContextMenuConfig {
  version: 1;
  targets: Record<string, ContextMenuTargetConfig>;
  customActions: ContextMenuCustomAction[];
}

export const EMPTY_CONTEXT_MENU_CONFIG: ContextMenuConfig = {
  version: 1,
  targets: {},
  customActions: [],
};

/** Target types + menu scopes the editor offers (free-form keys also work). */
export const CONTEXT_MENU_SCOPES: { id: string; label: string }[] = [
  { id: '*', label: 'Everywhere (*)' },
  { id: 'file', label: 'File' },
  { id: 'folder', label: 'Folder' },
  { id: 'tab', label: 'Tab' },
  { id: 'editor', label: 'Editor' },
  { id: 'input', label: 'Text input' },
  { id: 'terminal', label: 'Terminal' },
  { id: 'db-cell', label: 'Database cell' },
  { id: 'db-row', label: 'Database row' },
  { id: 'db-table', label: 'Database table' },
  { id: 'agent-message', label: 'Agent message' },
  { id: 'agent-conversation', label: 'Agent conversation' },
  { id: 'link', label: 'Link' },
  { id: 'image', label: 'Image' },
  { id: 'browser-page', label: 'Browser page' },
  { id: 'keychain-item', label: 'Keychain item' },
  { id: 'diagram-node', label: 'Diagram node' },
  { id: 'diagram-edge', label: 'Diagram edge' },
  { id: 'sidebar-panel', label: 'Sidebar panel' },
  { id: 'pinned-app', label: 'Pinned app' },
  { id: 'git-change', label: 'Git change' },
  { id: 'github-repo', label: 'GitHub repo' },
  { id: 'search-result', label: 'Search result' },
  { id: 'chrome', label: 'Shell chrome' },
  { id: 'empty', label: 'Empty area' },
  { id: 'clipboard', label: 'Clipboard (root)' },
  { id: 'window', label: 'Window submenu' },
  { id: 'layout', label: 'Layout submenu' },
  { id: 'view', label: 'View submenu' },
  { id: 'app', label: 'App submenu' },
];

export interface ContextMenuCatalogEntry {
  id: string;
  label: string;
  /** Default submenu group from the registry (`primary` = top-level). */
  group?: string | undefined;
}

/** Explorer catalogue for one target type, derived from the registry. */
function explorerCatalog(scope: 'file' | 'folder'): ContextMenuCatalogEntry[] {
  return EXPLORER_CONTEXT_ACTIONS.filter((action) => action.targets.includes(scope)).map(
    (action) => ({ id: action.id, label: action.label, group: action.group }),
  );
}

/**
 * Known built-in action ids per scope, so the settings editor can list
 * actions even when the owning panel is not mounted. File/folder
 * entries derive from the canonical registry
 * (context-menu-registry.ts), including each action's default group.
 * Hook-provided ids not listed here still appear in the editor once
 * referenced in config, and customization applies to them by id
 * regardless.
 */
export const CONTEXT_MENU_CATALOG: Record<string, ContextMenuCatalogEntry[]> = {
  file: explorerCatalog('file'),
  folder: explorerCatalog('folder'),
  clipboard: [
    { id: 'clipboard.cut', label: 'Cut' },
    { id: 'clipboard.copy', label: 'Copy' },
    { id: 'clipboard.paste', label: 'Paste' },
    { id: 'clipboard.select-all', label: 'Select all' },
    { id: 'clipboard.history', label: 'Clipboard history…' },
  ],
  tab: [
    { id: 'tab.activate', label: 'Open' },
    { id: 'tab.float', label: 'Float tab' },
    { id: 'tab.split-right', label: 'Split right' },
    { id: 'tab.split-below', label: 'Split below' },
    { id: 'tab.pin', label: 'Pin / unpin tab' },
    { id: 'tab.toggle-readonly', label: 'Make readonly / writable' },
    { id: 'tab.reopen-closed', label: 'Reopen closed editor' },
    { id: 'tab.copy-path', label: 'Copy path' },
    { id: 'tab.copy-relative-path', label: 'Copy relative path' },
    { id: 'tab.reveal-in-explorer', label: 'Reveal in Explorer' },
    { id: 'tab.close', label: 'Close' },
    { id: 'tab.close-others', label: 'Close others' },
    { id: 'tab.close-right', label: 'Close to the right' },
    { id: 'tab.close-saved', label: 'Close saved' },
  ],
  link: [
    { id: 'link.open', label: 'Open link' },
    { id: 'link.copy', label: 'Copy link address' },
  ],
  image: [
    { id: 'image.open', label: 'Open image' },
    { id: 'image.copy-url', label: 'Copy image address' },
  ],
  window: [
    { id: 'window.pin', label: 'Pin / unpin panel' },
    { id: 'window.split-right', label: 'Split right' },
    { id: 'window.split-below', label: 'Split below' },
    { id: 'window.float', label: 'Float / tile window' },
    { id: 'window.minimize', label: 'Minimize window' },
    { id: 'window.always-on-top', label: 'Toggle always on top' },
    { id: 'window.raise', label: 'Raise window' },
    { id: 'window.lower', label: 'Lower window' },
    { id: 'window.bring-to-front', label: 'Bring window to front' },
    { id: 'window.send-to-back', label: 'Send window to back' },
    { id: 'window.picture-in-picture', label: 'Picture in picture' },
    { id: 'window.snap-left-half', label: 'Snap left half' },
    { id: 'window.snap-right-half', label: 'Snap right half' },
    { id: 'window.snap-full', label: 'Snap full screen' },
    { id: 'window.maximize', label: 'Maximize / restore' },
    { id: 'window.close', label: 'Close panel' },
  ],
  layout: [
    { id: 'layout.save', label: 'Save layout' },
    { id: 'layout.undo', label: 'Previous layout' },
    { id: 'layout.redo', label: 'Next layout' },
    { id: 'layout.reset', label: 'Reset layout (close all)' },
    { id: 'layout.edit-shell', label: 'Edit shell layout' },
  ],
  view: [
    { id: 'view.toggle-sidebar', label: 'Toggle sidebar' },
    { id: 'view.toggle-secondary-sidebar', label: 'Toggle secondary sidebar' },
    { id: 'view.toggle-secondary-panel', label: 'Toggle secondary panel' },
    { id: 'view.panels', label: 'Panels submenu' },
  ],
  app: [
    { id: 'app.palette', label: 'Command palette' },
    { id: 'app.settings', label: 'Preferences' },
    { id: 'app.find-in-files', label: 'Find in files…' },
    { id: 'app.edit-shell-layout', label: 'Edit shell layout (chrome)' },
  ],
};

/**
 * The Dockflow profile's context-menu defaults, derived from the
 * canonical registry: Explorer file/folder menus keep the registry
 * action order + default groups and only the Explorer sections — the
 * shell Window/Layout/View/App submenus are not appended. Shipped as
 * `.data/resourcepacks/dockflow/profiles/context-menu.yaml`
 * (sync-tested against this derivation); the user's
 * `general.contextMenu` layer merges over it, so every action stays
 * hideable/renameable/reorderable/regroupable and every hidden
 * section re-showable.
 */
export function dockflowContextMenuDefaults(): ContextMenuConfig {
  const explorerTarget = (scope: 'file' | 'folder'): ContextMenuTargetConfig => {
    const actions = EXPLORER_CONTEXT_ACTIONS.filter((action) => action.targets.includes(scope));
    return {
      order: actions.map((action) => action.id),
      groups: Object.fromEntries(actions.map((action) => [action.id, action.group])),
      groupOrder: [...CONTEXT_MENU_GROUP_ORDER],
      sections: [...EXPLORER_CONTEXT_MENU_SECTIONS],
      hiddenSections: CONTEXT_MENU_SECTIONS.filter(
        (section) => !EXPLORER_CONTEXT_MENU_SECTIONS.includes(section),
      ),
    };
  };
  return {
    version: 1,
    targets: { file: explorerTarget('file'), folder: explorerTarget('folder') },
    customActions: [],
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const stringList = (value: unknown): string[] | undefined =>
  Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : undefined;

const stringRecord = (value: unknown): Record<string, string> | undefined => {
  if (!isRecord(value)) return undefined;
  const entries = Object.entries(value).filter(
    (entry): entry is [string, string] => typeof entry[1] === 'string',
  );
  return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

function parseTargetConfig(raw: unknown): ContextMenuTargetConfig | null {
  if (!isRecord(raw)) return null;
  const config: ContextMenuTargetConfig = {
    hidden: stringList(raw.hidden),
    order: stringList(raw.order),
    labels: stringRecord(raw.labels),
    groups: stringRecord(raw.groups),
    groupOrder: stringList(raw.groupOrder),
    groupLabels: stringRecord(raw.groupLabels),
    sections: stringList(raw.sections),
    hiddenSections: stringList(raw.hiddenSections),
    rootSections: stringList(raw.rootSections),
  };
  return Object.values(config).some((value) => value !== undefined) ? config : null;
}

export const CUSTOM_KINDS: CustomActionKind[] = ['command', 'panel', 'file', 'url', 'shell'];

function parseCustomAction(raw: unknown): ContextMenuCustomAction | null {
  if (!isRecord(raw)) return null;
  const id = typeof raw.id === 'string' ? raw.id.trim() : '';
  const label = typeof raw.label === 'string' ? raw.label.trim() : '';
  const value = typeof raw.value === 'string' ? raw.value : '';
  if (!id || !label || !value) return null;
  if (!CUSTOM_KINDS.includes(raw.kind as CustomActionKind)) return null;
  return {
    id,
    label,
    kind: raw.kind as CustomActionKind,
    value,
    group: typeof raw.group === 'string' && raw.group ? raw.group : undefined,
    targets: stringList(raw.targets),
    confirm: raw.confirm === true ? true : undefined,
  };
}

/** Parse + sanitise an unknown config (settings value / imported JSON). */
export function parseContextMenuConfig(raw: unknown): ContextMenuConfig {
  if (!isRecord(raw)) return EMPTY_CONTEXT_MENU_CONFIG;
  const targets: Record<string, ContextMenuTargetConfig> = {};
  if (isRecord(raw.targets)) {
    for (const [scope, entry] of Object.entries(raw.targets)) {
      const parsed = parseTargetConfig(entry);
      if (parsed) targets[scope] = parsed;
    }
  }
  const customActions = Array.isArray(raw.customActions)
    ? raw.customActions
        .map(parseCustomAction)
        .filter((entry): entry is ContextMenuCustomAction => entry !== null)
    : [];
  return { version: 1, targets, customActions };
}

function unionLists(a: string[] | undefined, b: string[] | undefined): string[] | undefined {
  if (!a && !b) return undefined;
  return [...new Set([...(a ?? []), ...(b ?? [])])];
}

/**
 * Merge two configs (theme-stack layering): `top` wins per target field;
 * custom actions merge by id, top wins. Used by profile layers.
 */
export function mergeContextMenuConfigs(
  base: ContextMenuConfig,
  top: ContextMenuConfig,
): ContextMenuConfig {
  const targets: Record<string, ContextMenuTargetConfig> = { ...base.targets };
  for (const [scope, entry] of Object.entries(top.targets)) {
    const existing = targets[scope] ?? {};
    targets[scope] = {
      hidden: entry.hidden ?? existing.hidden,
      order: entry.order ?? existing.order,
      labels: { ...existing.labels, ...entry.labels },
      groups: { ...existing.groups, ...entry.groups },
      groupOrder: entry.groupOrder ?? existing.groupOrder,
      groupLabels: { ...existing.groupLabels, ...entry.groupLabels },
      sections: entry.sections ?? existing.sections,
      // Top layer wins outright (an explicit [] re-shows profile-hidden
      // sections); union only applies between * and scope in one config.
      hiddenSections: entry.hiddenSections ?? existing.hiddenSections,
      rootSections: entry.rootSections ?? existing.rootSections,
    };
  }
  const byId = new Map(base.customActions.map((action) => [action.id, action]));
  for (const action of top.customActions) byId.set(action.id, action);
  return { version: 1, targets, customActions: [...byId.values()] };
}

function scopeConfig(config: ContextMenuConfig, scope: string): ContextMenuTargetConfig {
  const global = config.targets['*'] ?? {};
  const own = scope === '*' ? {} : (config.targets[scope] ?? {});
  return {
    hidden: [...(global.hidden ?? []), ...(own.hidden ?? [])],
    order: own.order ?? global.order,
    labels: { ...global.labels, ...own.labels },
    groups: { ...global.groups, ...own.groups },
    groupOrder: own.groupOrder ?? global.groupOrder,
    groupLabels: { ...global.groupLabels, ...own.groupLabels },
    sections: own.sections ?? global.sections,
    hiddenSections: unionLists(global.hiddenSections, own.hiddenSections),
    rootSections: unionLists(global.rootSections, own.rootSections),
  };
}

/**
 * Resolve the section layout for one scope: canonical order reordered by
 * the config's `sections`, minus `hiddenSections`, each flagged root vs
 * submenu. Clipboard is invariant (2026-12-28): always present,
 * always at root, in every profile — config cannot hide or demote it.
 */
export function resolveContextMenuSections(
  scope: string,
  config: ContextMenuConfig,
  canonical: readonly string[],
): { id: string; root: boolean }[] {
  const own = scopeConfig(config, scope);
  const hidden = new Set((own.hiddenSections ?? []).filter((id) => id !== 'clipboard'));
  const root = new Set([...(own.rootSections ?? []), 'clipboard']);
  const listed = (own.sections ?? []).filter((id) => canonical.includes(id));
  const ordered = [...listed, ...canonical.filter((id) => !listed.includes(id))];
  return ordered.filter((id) => !hidden.has(id)).map((id) => ({ id, root: root.has(id) }));
}

/**
 * Apply customization to a hook-provided action list for one scope:
 * drop hidden, rename, regroup, reorder (listed ids first, in listed
 * order; the rest keep hook order). Submenus are customized recursively
 * under the same scope.
 */
export function customizeContextActions(
  actions: ToolbarAction[],
  scope: string,
  config: ContextMenuConfig,
): ToolbarAction[] {
  const own = scopeConfig(config, scope);
  const hidden = new Set(own.hidden ?? []);
  const customized = actions
    .filter((action) => !hidden.has(action.id))
    .map((action) => ({
      ...action,
      label: own.labels?.[action.id] ?? action.label,
      group: own.groups?.[action.id] ?? action.group,
      submenu: action.submenu ? customizeContextActions(action.submenu, scope, config) : undefined,
    }))
    .filter((action) => !action.submenu || action.submenu.length > 0);
  if (!own.order || own.order.length === 0) return customized;
  const rank = new Map(own.order.map((id, index) => [id, index]));
  return customized
    .map((action, index) => ({ action, index }))
    .sort(
      (a, b) =>
        (rank.get(a.action.id) ?? Number.MAX_SAFE_INTEGER) -
          (rank.get(b.action.id) ?? Number.MAX_SAFE_INTEGER) || a.index - b.index,
    )
    .map(({ action }) => action);
}

/** Submenu display label for a group under a scope (rename support). */
export function contextGroupLabel(group: string, scope: string, config: ContextMenuConfig): string {
  return scopeConfig(config, scope).groupLabels?.[group] ?? group;
}

/** Preferred submenu order for a scope (undefined = canonical order). */
export function contextGroupOrder(scope: string, config: ContextMenuConfig): string[] | undefined {
  return scopeConfig(config, scope).groupOrder;
}

/** Fill {path}/{name}/… templates from the clicked target's payload. */
export function fillContextTemplate(
  value: string,
  payload: Record<string, string>,
  label?: string | undefined,
): string {
  return value.replace(/\{([a-zA-Z-]+)\}/g, (match, key: string) => {
    if (key === 'label') return label ?? match;
    return payload[key] ?? match;
  });
}
