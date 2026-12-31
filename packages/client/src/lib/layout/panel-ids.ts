/**
 * Panel ids derive from the canonical catalogue in
 * `@dockflow/lib/panel-ids` (#1730); this module only adds the
 * Dockview component-name constants for dynamic panels.
 */
export { PANEL_IDS, type PanelId } from '@dockflow/lib/panel-ids';

/** Dockview component names for dynamic panels (leaf constants so blob
 * serialisation can read them without cycling through the registry). */
export const EDITOR_FILE_COMPONENT = 'editor-file';
export const BROWSER_PAGE_PREFIX = 'browser:';
export const BROWSER_PAGE_COMPONENT = 'browser-page';
export const SEARCH_EDITOR_PREFIX = 'search:';
export const TERMINAL_SESSION_PREFIX = 'terminal:';
export const TERMINAL_SESSION_COMPONENT = 'terminal-session';
