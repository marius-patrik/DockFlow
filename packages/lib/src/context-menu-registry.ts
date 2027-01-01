/**
 * Canonical context-menu registry: the single definition of menu
 * sections, per-context section order, submenu groups + group order,
 * and the Explorer file/folder action defaults (ids, labels, default
 * group, targets, registration order).
 *
 * Everything else derives from this file:
 * - GlobalContextMenu assembles sections via
 *   `contextMenuSectionsForContext` + `resolveContextMenuSections`.
 * - `groupContextActions` (toolbar.ts) orders submenus by
 *   `CONTEXT_MENU_GROUP_ORDER`.
 * - Explorer (FileTree) groups its actions via `explorerActionGroup`.
 * - The settings catalogue (`CONTEXT_MENU_CATALOG` file/folder) and the
 *   Dockflow profile defaults (`dockflowContextMenuDefaults`, shipped
 *   as `.data/resourcepacks/dockflow/profiles/context-menu.yaml` and
 *   sync-tested) are derived in context-menu-config.ts.
 *
 * Defaults only: `general.contextMenu` hides/renames/reorders/regroups
 * any action per target type, including back to `primary`, and can
 * re-show any section a profile hides. Clipboard always renders at
 * root (enforced in resolveContextMenuSections).
 */

/** Named menu sections GlobalContextMenu assembles, in canonical order. */
export const CONTEXT_MENU_SECTIONS = [
  'edit-layout',
  'target',
  'send-to',
  'provider-extras',
  'primary',
  'clipboard',
  'find-in-files',
  'shell-element',
  'target-groups',
  'contributions',
  'panel',
  'window',
  'layout',
  'view',
  'app',
] as const;

export type ContextMenuSectionId = (typeof CONTEXT_MENU_SECTIONS)[number];

/**
 * Canonical section order per menu context (what was clicked, resolved
 * by lib/context-target). Unknown contexts fall back to `generic`.
 * Per-scope config (`sections`/`hiddenSections`/`rootSections` in
 * `general.contextMenu`) reorders/hides/flattens these at resolve time.
 */
export const CONTEXT_MENU_CONTEXT_SECTIONS: Record<string, readonly ContextMenuSectionId[]> = {
  input: ['target', 'send-to', 'provider-extras', 'clipboard', 'shell-element', 'target-groups'],
  editor: [
    'target',
    'send-to',
    'provider-extras',
    'clipboard',
    'primary',
    'find-in-files',
    'target-groups',
    'contributions',
    'panel',
    'window',
    'layout',
    'view',
    'app',
  ],
  tab: [
    'target',
    'send-to',
    'provider-extras',
    'primary',
    'clipboard',
    'shell-element',
    'target-groups',
    'contributions',
    'panel',
    'window',
    'layout',
    'view',
    'app',
  ],
  generic: [
    'edit-layout',
    'target',
    'send-to',
    'provider-extras',
    'primary',
    'clipboard',
    'shell-element',
    'target-groups',
    'contributions',
    'panel',
    'window',
    'layout',
    'view',
    'app',
  ],
  chrome: [
    'edit-layout',
    'target',
    'send-to',
    'provider-extras',
    'primary',
    'clipboard',
    'shell-element',
    'target-groups',
    'contributions',
    'panel',
    'window',
    'layout',
    'view',
    'app',
  ],
};

/** Canonical sections for one menu context (generic fallback). */
export function contextMenuSectionsForContext(context: string): readonly ContextMenuSectionId[] {
  return CONTEXT_MENU_CONTEXT_SECTIONS[context] ?? CONTEXT_MENU_CONTEXT_SECTIONS.generic ?? [];
}

/**
 * Canonical submenu groups in display order. `primary` is not a group:
 * it renders top-level. Explorer groups (New/Organize/Music) precede
 * the shell groups; custom groups follow in name order unless the
 * config's `groupOrder` ranks them.
 */
export const CONTEXT_MENU_GROUP_ORDER = [
  'New',
  'Organize',
  'Music',
  'Clipboard',
  'Panel',
  'Window',
  'Layout',
  'View',
  'App',
] as const;

export interface ExplorerContextActionDefault {
  id: string;
  label: string;
  /** Default submenu group; `primary` renders top-level. */
  group: string;
  /** Target types the action registers for. */
  targets: readonly ('file' | 'folder')[];
}

/**
 * Explorer file/folder actions in registration order (FileTree
 * `entryActions` registers exactly these ids; bulk verbs replace the
 * single-item copy/cut/delete on a multi-selection, `file.open` is
 * file-only, music actions register for folders and audio files).
 * Primary verbs stay top-level; secondary actions collect into the
 * New/Organize/Music submenus so the menu stays short — grouping, not
 * removal: every action stays reachable and regroupable.
 */
export const EXPLORER_CONTEXT_ACTIONS: readonly ExplorerContextActionDefault[] = [
  { id: 'file.bulk-copy', label: 'Copy items', group: 'primary', targets: ['file', 'folder'] },
  { id: 'file.bulk-cut', label: 'Cut items', group: 'primary', targets: ['file', 'folder'] },
  { id: 'file.bulk-delete', label: 'Delete items', group: 'primary', targets: ['file', 'folder'] },
  { id: 'file.open', label: 'Open', group: 'primary', targets: ['file'] },
  { id: 'file.open-in-music', label: 'Open in Music', group: 'Music', targets: ['file', 'folder'] },
  {
    id: 'file.add-to-music-library',
    label: 'Add to Music library',
    group: 'Music',
    targets: ['file', 'folder'],
  },
  { id: 'file.new-file', label: 'New file', group: 'New', targets: ['file', 'folder'] },
  { id: 'file.new-folder', label: 'New folder', group: 'New', targets: ['file', 'folder'] },
  { id: 'file.copy', label: 'Copy', group: 'primary', targets: ['file', 'folder'] },
  { id: 'file.cut', label: 'Cut', group: 'primary', targets: ['file', 'folder'] },
  { id: 'file.paste', label: 'Paste', group: 'primary', targets: ['file', 'folder'] },
  { id: 'file.copy-path', label: 'Copy path', group: 'primary', targets: ['file', 'folder'] },
  { id: 'file.favourite', label: 'Favourite', group: 'Organize', targets: ['file', 'folder'] },
  { id: 'file.tags', label: 'Edit tags', group: 'Organize', targets: ['file', 'folder'] },
  { id: 'file.rename', label: 'Rename', group: 'primary', targets: ['file', 'folder'] },
  { id: 'file.delete', label: 'Delete', group: 'primary', targets: ['file', 'folder'] },
];

/** Default context-menu group for an Explorer action id. */
export function explorerActionGroup(actionId: string): string {
  return EXPLORER_CONTEXT_ACTIONS.find((action) => action.id === actionId)?.group ?? 'primary';
}

/**
 * Sections the Dockflow profile keeps on file/folder menus, in order.
 * The shell Window/Layout/View/App submenus (and shell-element /
 * edit-layout / find-in-files rows) are not appended to an Explorer
 * menu by default — they belong to chrome/tab menus and stay
 * re-enableable per scope via `general.contextMenu` hiddenSections.
 * Panel contributions still collect into the Panel submenu (deduped
 * against target actions), so nothing registered becomes unreachable.
 */
export const EXPLORER_CONTEXT_MENU_SECTIONS: readonly ContextMenuSectionId[] = [
  'target',
  'send-to',
  'clipboard',
  'target-groups',
  'contributions',
  'panel',
];
