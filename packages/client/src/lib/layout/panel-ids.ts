/**
 * Panel ids derive from the canonical catalogue in
 * `@dockflow/lib/panel-ids` (#1730); this module only adds the
 * Dockview component-name constants for dynamic panels.
 *
 * Leaf module: it must not import the panel registry or any
 * component. The registry imports components (DockviewTab,
 * GlobalToolbar) that import the layout facade, which reaches
 * layout/blob.ts — so anything blob.ts reads at module top level
 * from the registry is still in its temporal dead zone when blob
 * evaluates first in that cycle. Component names therefore live
 * here, where blob serialisation can read them cycle-free.
 */
import { PANEL_IDS, type PanelId } from '@dockflow/lib/panel-ids';
import {
  DOCUMENT_FILE_COMPONENT,
  LEGACY_PDF_FILE_COMPONENT,
} from '@dockflow/plugin-document/functions/document';

export { PANEL_IDS, type PanelId };

/** Dockview component names for dynamic panels (leaf constants so blob
 * serialisation can read them without cycling through the registry). */
export const EDITOR_FILE_COMPONENT = 'editor-file';
export const BROWSER_PAGE_PREFIX = 'browser:';
export const BROWSER_PAGE_COMPONENT = 'browser-page';
export const SEARCH_EDITOR_PREFIX = 'search:';
/** Search editors are dynamic tabs: id `search:<id>`, spec in params. */
export const SEARCH_EDITOR_COMPONENT = 'search-editor';
export const TERMINAL_SESSION_PREFIX = 'terminal:';
export const TERMINAL_SESSION_COMPONENT = 'terminal-session';

/**
 * Every Dockview content-component name that exists: the panel
 * catalogue plus the dynamic/legacy components. This is the one
 * definition both the Dockview component map (panel-registry.ts)
 * and saved-layout pruning (layout/blob.ts) derive from (#1730) —
 * a component added here restores from saved layouts in the same
 * change.
 */
export const DOCKVIEW_COMPONENT_NAMES: readonly string[] = [
  ...PANEL_IDS,
  BROWSER_PAGE_COMPONENT,
  DOCUMENT_FILE_COMPONENT,
  LEGACY_PDF_FILE_COMPONENT,
  'editor',
  'pdf',
  // Legacy Appearance / Layout editor tabs restore as the one
  // Settings app (legacyAppearance/legacyLayout sources).
  'appearance',
  'layout',
  SEARCH_EDITOR_COMPONENT,
  EDITOR_FILE_COMPONENT,
  TERMINAL_SESSION_COMPONENT,
];
