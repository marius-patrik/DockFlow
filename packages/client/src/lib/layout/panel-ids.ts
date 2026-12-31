/** Every registered panel id, in palette/sidebar order. */
export const PANEL_IDS = [
  'files',
  'git',
  'github',
  'flow',
  'data',
  'agent',
  'browser',
  'keychain',
  'document',
  'image',
  'slide',
  'sheet',
  'illustrator',
  'terminal',
  'problems',
  'remote',
  'blender',
  'kicad',
  'cad',
  'music',
  'video',
  'settings',
  'layout',
  'appearance',
] as const;

export type PanelId = (typeof PANEL_IDS)[number];

/** Dockview component names for dynamic panels (leaf constants so blob
 * serialisation can read them without cycling through the registry). */
export const EDITOR_FILE_COMPONENT = 'editor-file';
export const BROWSER_PAGE_PREFIX = 'browser:';
export const BROWSER_PAGE_COMPONENT = 'browser-page';
export const SEARCH_EDITOR_PREFIX = 'search:';
export const TERMINAL_SESSION_PREFIX = 'terminal:';
export const TERMINAL_SESSION_COMPONENT = 'terminal-session';
