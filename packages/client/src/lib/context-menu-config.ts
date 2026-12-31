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

/**
 * Known built-in action ids per scope, so the settings editor can list
 * actions even when the owning panel is not mounted. Hook-provided ids
 * not listed here still appear in the editor once referenced in config,
 * and customization applies to them by id regardless.
 */
export const CONTEXT_MENU_CATALOG: Record<string, { id: string; label: string }[]> = {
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

export const CUSTOM_KINDS: CustomActionKind[] = ['command', 'panel', 'file', 'url', 'shell'];
