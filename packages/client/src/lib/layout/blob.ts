/**
 * Layout blob load/reset + Dockview init wiring. Split from layout.ts.
 */

import { DOCUMENT_FILE_COMPONENT, LEGACY_PDF_FILE_COMPONENT } from '@/lib/document';
import { BROWSER_PAGE_COMPONENT, EDITOR_FILE_COMPONENT, PANEL_IDS } from '@/lib/layout/panel-ids';
import { TERMINAL_SESSION_COMPONENT } from '@/lib/terminal-sessions/is-terminal-panel-id';

export const KNOWN_COMPONENTS = new Set<string>([
  ...PANEL_IDS,
  EDITOR_FILE_COMPONENT,
  BROWSER_PAGE_COMPONENT,
  DOCUMENT_FILE_COMPONENT,
  LEGACY_PDF_FILE_COMPONENT,
  TERMINAL_SESSION_COMPONENT,
  'pdf',
]);

export type SerializedNode = {
  type?: string | undefined;
  data?: unknown | undefined;
  [key: string]: unknown;
};
